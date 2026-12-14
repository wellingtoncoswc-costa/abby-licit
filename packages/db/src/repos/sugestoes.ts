import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { cnaeTermo, empresaCnae, sugestaoTermo } from "../schema/index.js";

export interface AmostraCnae {
  empresaCnaeId: number;
  empresaId: number;
  codigo: string;
  naoServe: string[];
  serve: string[];
  servePelaIa: string[];
  /** Termos do CNAE e sugestões já decididas (aceitas ou recusadas). */
  existentes: string[];
}

interface LinhaFeedback {
  valor: "serve" | "nao_serve";
  objeto: string;
  cnaes: { codigo: string; encaixe: string }[] | null;
  por_termo: string[];
}

/** Para cada CNAE, os objetos que você marcou "serve" ou "não serve" (último feedback de cada edital). */
export async function amostrasDeFeedback(db: Db): Promise<AmostraCnae[]> {
  const cnaes = await db.select().from(empresaCnae);
  const termos = await db.select({ cnae: cnaeTermo.empresaCnaeId, termo: cnaeTermo.termo }).from(cnaeTermo);
  // As pendentes ficam de fora: são refeitas a cada rodada, com as evidências novas.
  const sugeridos = await db.select({ cnae: sugestaoTermo.empresaCnaeId, termo: sugestaoTermo.termo }).from(sugestaoTermo).where(ne(sugestaoTermo.situacao, "pendente"));
  const r: AmostraCnae[] = [];
  for (const empresaId of new Set(cnaes.map((c) => c.empresaId))) {
    const linhas = (
      await db.execute(sql`
        select fb.valor::text as valor, e.objeto, cl.cnaes, coalesce(tr.cnaes_por_termo, '{}') as por_termo
        from (select distinct on (edital_id) edital_id, valor from feedback where empresa_id = ${empresaId} order by edital_id, id desc) fb
        join edital e on e.id = fb.edital_id
        left join lateral (select cnaes from classificacao where edital_id = e.id and empresa_id = ${empresaId} order by atualizado_em desc, id desc limit 1) cl on true
        left join triagem tr on tr.edital_id = e.id and tr.empresa_id = ${empresaId}
        where fb.valor in ('serve', 'nao_serve')`)
    ).rows as unknown as LinhaFeedback[];
    for (const c of cnaes.filter((x) => x.empresaId === empresaId)) {
      const a: AmostraCnae = {
        empresaCnaeId: c.id,
        empresaId,
        codigo: c.codigo,
        naoServe: [],
        serve: [],
        servePelaIa: [],
        existentes: [...termos.filter((t) => t.cnae === c.id), ...sugeridos.filter((t) => t.cnae === c.id)].map((t) => t.termo),
      };
      for (const l of linhas) {
        const pelaIa = (l.cnaes ?? []).some((x) => x.codigo === c.codigo);
        const peloTermo = l.por_termo.includes(c.codigo);
        if (!pelaIa && !peloTermo) continue; // o edital não é deste CNAE
        if (l.valor === "nao_serve") a.naoServe.push(l.objeto);
        else {
          a.serve.push(l.objeto);
          if (pelaIa && !peloTermo) a.servePelaIa.push(l.objeto);
        }
      }
      r.push(a);
    }
  }
  return r;
}

/** Grava a sugestão; se já existe, só atualiza as evidências quando ainda está pendente (aceita e recusada ficam como estão). */
export async function gravarSugestao(db: Db, s: { empresaCnaeId: number; termo: string; tipo: "incluir" | "excluir"; evidencias: number }) {
  await db
    .insert(sugestaoTermo)
    .values(s)
    .onConflictDoUpdate({
      target: [sugestaoTermo.empresaCnaeId, sugestaoTermo.termo, sugestaoTermo.tipo],
      set: { evidencias: s.evidencias, atualizadoEm: new Date() },
      setWhere: eq(sugestaoTermo.situacao, "pendente"),
    });
}

/** Sugestões pendentes de um CNAE da empresa, das mais fortes para as mais fracas. */
export async function sugestoesPendentes(db: Db, empresaId: number, empresaCnaeId: number) {
  return db
    .select({ id: sugestaoTermo.id, termo: sugestaoTermo.termo, tipo: sugestaoTermo.tipo, evidencias: sugestaoTermo.evidencias })
    .from(sugestaoTermo)
    .innerJoin(empresaCnae, eq(empresaCnae.id, sugestaoTermo.empresaCnaeId))
    .where(and(eq(sugestaoTermo.empresaCnaeId, empresaCnaeId), eq(empresaCnae.empresaId, empresaId), eq(sugestaoTermo.situacao, "pendente")))
    .orderBy(sql`${sugestaoTermo.evidencias} desc`, sugestaoTermo.termo);
}

/** Aceita (cria o termo com origem `feedback`) ou recusa. Devolve falso se a sugestão não é da empresa. */
export async function decidirSugestao(db: Db, empresaId: number, sugestaoId: number, aceitar: boolean): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [s] = await tx
      .select({ id: sugestaoTermo.id, cnae: sugestaoTermo.empresaCnaeId, termo: sugestaoTermo.termo, tipo: sugestaoTermo.tipo, situacao: sugestaoTermo.situacao })
      .from(sugestaoTermo)
      .innerJoin(empresaCnae, eq(empresaCnae.id, sugestaoTermo.empresaCnaeId))
      .where(and(eq(sugestaoTermo.id, sugestaoId), eq(empresaCnae.empresaId, empresaId)));
    if (!s) return false;
    if (s.situacao !== "pendente") return true; // já decidida: repetir o clique não muda nada
    if (aceitar) await tx.insert(cnaeTermo).values({ empresaCnaeId: s.cnae, termo: s.termo, tipo: s.tipo, origem: "feedback" }).onConflictDoNothing();
    await tx.update(sugestaoTermo).set({ situacao: aceitar ? "aceita" : "recusada" }).where(eq(sugestaoTermo.id, s.id));
    return true;
  });
}

/** Por dia, dos 10 primeiros do ranking, quantos você marcou "serve" e quantos "não serve" (critério de saída do MVP). */
export async function relevanciaDoTopo(db: Db, empresaId: number) {
  const r = await db.execute(sql`
    with posicoes as (
      select r.edital_id, (r.criado_em at time zone 'America/Bahia')::date as dia,
             row_number() over (partition by (r.criado_em at time zone 'America/Bahia')::date order by r.nota desc, r.edital_id) as pos
      from ranking r
      where r.empresa_id = ${empresaId} and not r.eliminado and r.criado_em > now() - interval '30 days'
    )
    select to_char(p.dia, 'YYYY-MM-DD') as dia,
           count(*) filter (where fb.valor::text = 'serve')::int as serve,
           count(*) filter (where fb.valor::text = 'nao_serve')::int as nao_serve
    from posicoes p
    left join lateral (select valor from feedback where edital_id = p.edital_id and empresa_id = ${empresaId} order by id desc limit 1) fb on true
    where p.pos <= 10
    group by p.dia order by p.dia`);
  return r.rows as { dia: string; serve: number; nao_serve: number }[];
}
