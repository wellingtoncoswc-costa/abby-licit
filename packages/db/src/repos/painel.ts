import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { distanciaKm, REGIOES_UF, type RegiaoBrasil } from "@abby-licit/core";
import type { Db } from "../cliente.js";
import { relevanciaDoTopo } from "./sugestoes.js";
import { alerta, classificacao, configuracao, edital, editalArquivo, editalItem, feedback, ficha, fonteDiario, municipio, orgao, ranking, triagem } from "../schema/index.js";

export type Aba = "ativos" | "descartados" | "marcados";
export interface FiltrosEditais {
  aba: Aba;
  ordem: "nota" | "prazo";
  tipo?: string;
  uf?: string;
  regiao?: RegiaoBrasil;
  /** Km da cidade base; 0 = sem limite. Sem valor e sem uf/regiao, vale o raio da empresa. */
  raio?: number;
  modalidade?: number;
  dispensa?: boolean;
  fonte?: "pncp" | "diario";
  busca?: string;
  valorMin?: string;
  valorMax?: string;
  pagina: number;
  tamanho: number;
}

interface Linha {
  id: number;
  nota: number;
  criado_em: Date;
  eliminado: boolean;
  motivo_eliminacao: string | null;
  objeto: string;
  valor_estimado: string | null;
  sigiloso: boolean;
  modalidade: number | null;
  fonte: "pncp" | "diario";
  data_encerramento: Date | null;
  link_portal: string | null;
  uf: string | null;
  orgao: string | null;
  cidade: string | null;
  latitude: number | null;
  longitude: number | null;
  base_latitude: number | null;
  base_longitude: number | null;
  motivo_classificacao: string | null;
  tipo: string | null;
  feedback: string | null;
}

const DISPENSA = 8;

/** Condições da aba e dos filtros sobre os aliases do `FROM` da listagem. */
function condicoes(empresaId: number, f: FiltrosEditais): SQL {
  const c: SQL[] = [sql`r.empresa_id = ${empresaId}`, sql`e.vinculado_a is null`];
  if (f.aba === "ativos") {
    c.push(sql`not r.eliminado`, sql`coalesce(fb.valor::text, '') not in ('descartado', 'nao_serve')`, sql`(e.data_encerramento is null or e.data_encerramento > now())`);
  } else if (f.aba === "marcados") c.push(sql`fb.valor::text = 'serve'`);
  else c.push(sql`(r.eliminado or fb.valor::text in ('descartado', 'nao_serve'))`);
  if (f.tipo) c.push(sql`c.tipo = ${f.tipo}`);
  if (f.uf) c.push(sql`e.uf = ${f.uf}`);
  if (f.regiao) c.push(sql`e.uf in (${sql.join(REGIOES_UF[f.regiao].map((u) => sql`${u}`), sql`, `)})`);
  // Sem escolha de lugar, o padrão é o raio da empresa; edital sem coordenada fica fora do raio.
  const raio = f.raio ?? (f.uf || f.regiao ? 0 : null);
  if (raio !== 0) {
    const limite = raio === null ? sql`em.raio_km` : sql`${raio}`;
    c.push(sql`(${limite} = 0 or 2 * 6371 * asin(sqrt(least(1, power(sin(radians(m.latitude - b.latitude) / 2), 2) + cos(radians(b.latitude)) * cos(radians(m.latitude)) * power(sin(radians(m.longitude - b.longitude) / 2), 2)))) <= ${limite})`);
  }
  if (f.modalidade !== undefined) c.push(sql`e.modalidade = ${f.modalidade}`);
  if (f.dispensa) c.push(sql`e.modalidade = ${DISPENSA}`);
  if (f.fonte) c.push(sql`e.fonte::text = ${f.fonte}`);
  if (f.valorMin) c.push(sql`e.valor_estimado >= ${f.valorMin}::numeric`);
  if (f.valorMax) c.push(sql`e.valor_estimado <= ${f.valorMax}::numeric`);
  if (f.busca) c.push(sql`(e.objeto ilike ${"%" + f.busca + "%"} or o.razao_social ilike ${"%" + f.busca + "%"})`);
  return sql.join(c, sql` and `);
}

const de = sql`
  from ranking r
  join edital e on e.id = r.edital_id
  left join orgao o on o.id = e.orgao_id
  left join municipio m on m.codigo_ibge = e.municipio_ibge
  join empresa em on em.id = r.empresa_id
  left join municipio b on b.codigo_ibge = em.municipio_base_ibge
  left join lateral (select motivo, tipo from classificacao where edital_id = e.id and empresa_id = r.empresa_id order by atualizado_em desc, id desc limit 1) c on true
  left join lateral (select valor from feedback where edital_id = e.id and empresa_id = r.empresa_id order by id desc limit 1) fb on true`;

/** A lista do painel: página de editais, o total e quantos estão acima do corte da ficha. */
export async function listarEditais(db: Db, empresaId: number, f: FiltrosEditais) {
  const onde = condicoes(empresaId, f);
  const ordem = f.ordem === "prazo" ? sql`e.data_encerramento asc nulls last, r.nota desc` : sql`r.nota desc, e.id desc`;
  const [cfg] = await db.select({ corte: configuracao.corteFicha, imediato: configuracao.limiteAlertaImediato, pesos: configuracao.pesos }).from(configuracao).where(eq(configuracao.empresaId, empresaId));
  const linhas = await db.execute(sql`
    select e.id, r.nota::float as nota, r.criado_em, r.eliminado, r.motivo_eliminacao, e.objeto, e.valor_estimado, e.sigiloso,
      e.modalidade, e.fonte, e.data_encerramento, e.link_portal, e.uf, o.razao_social as orgao, m.nome as cidade,
      m.latitude, m.longitude, b.latitude as base_latitude, b.longitude as base_longitude,
      c.motivo as motivo_classificacao, c.tipo, fb.valor::text as feedback
    ${de} where ${onde} order by ${ordem} limit ${f.tamanho} offset ${(f.pagina - 1) * f.tamanho}`);
  const [t] = (await db.execute(sql`select count(*)::int as total, count(*) filter (where r.nota >= ${cfg?.corte ?? 60})::int as acima ${de} where ${onde}`)).rows as { total: number; acima: number }[];
  return {
    itens: (linhas.rows as unknown as Linha[]).map((l) => ({
      id: l.id,
      nota: l.nota,
      chegouEm: l.criado_em,
      objeto: l.objeto,
      orgao: l.orgao,
      cidade: l.cidade,
      uf: l.uf,
      valor: l.valor_estimado,
      sigiloso: l.sigiloso,
      modalidade: l.modalidade,
      dispensa: l.modalidade === DISPENSA,
      fonte: l.fonte,
      tipo: l.tipo,
      dataEncerramento: l.data_encerramento,
      link: l.link_portal,
      // Na aba de descartados, o motivo é o do descarte; nas outras, o da classificação.
      motivo: l.eliminado ? l.motivo_eliminacao : l.feedback === "descartado" || l.feedback === "nao_serve" ? "Você descartou este edital." : l.motivo_classificacao,
      feedback: l.feedback,
      eliminado: l.eliminado,
      distanciaKm:
        l.latitude !== null && l.longitude !== null && l.base_latitude !== null && l.base_longitude !== null
          ? Math.round(distanciaKm({ latitude: l.base_latitude, longitude: l.base_longitude }, { latitude: l.latitude, longitude: l.longitude }))
          : null,
    })),
    total: t?.total ?? 0,
    acimaDoCorte: t?.acima ?? 0,
    pagina: f.pagina,
    tamanho: f.tamanho,
    config: { corteFicha: cfg?.corte ?? 60, limiteAlertaImediato: cfg?.imediato ?? 80, pesos: cfg?.pesos ?? {} },
  };
}

/** Tudo de um edital para a tela dele, ou nulo se ele não está no ranking da empresa. */
export async function detalheEdital(db: Db, editalId: number, empresaId: number) {
  const [l] = await db
    .select({ e: edital, orgao: orgao.razaoSocial, cidade: municipio.nome, r: ranking })
    .from(edital)
    .innerJoin(ranking, and(eq(ranking.editalId, edital.id), eq(ranking.empresaId, empresaId)))
    .leftJoin(orgao, eq(orgao.id, edital.orgaoId))
    .leftJoin(municipio, eq(municipio.codigoIbge, edital.municipioIbge))
    .where(eq(edital.id, editalId));
  if (!l) return null;
  const [cl] = await db.select().from(classificacao).where(and(eq(classificacao.editalId, editalId), eq(classificacao.empresaId, empresaId))).orderBy(desc(classificacao.atualizadoEm), desc(classificacao.id)).limit(1);
  const [tr] = await db.select().from(triagem).where(and(eq(triagem.editalId, editalId), eq(triagem.empresaId, empresaId)));
  const itens = await db.select().from(editalItem).where(eq(editalItem.editalId, editalId)).orderBy(editalItem.numero);
  const [fi] = await db.select().from(ficha).where(and(eq(ficha.editalId, editalId), eq(ficha.nivel, "resumida")));
  const arquivos = await db
    .select({ id: editalArquivo.id, titulo: editalArquivo.titulo, tipo: editalArquivo.tipo, tamanho: editalArquivo.tamanho, paginas: editalArquivo.paginas, guardado: sql<boolean>`${editalArquivo.chaveArmazenamento} is not null` })
    .from(editalArquivo)
    .where(eq(editalArquivo.editalId, editalId))
    .orderBy(editalArquivo.id);
  const historico = await db.select({ valor: feedback.valor, criadoEm: feedback.criadoEm }).from(feedback).where(and(eq(feedback.editalId, editalId), eq(feedback.empresaId, empresaId))).orderBy(desc(feedback.id));
  const [cfg] = await db.select({ corte: configuracao.corteFicha, imediato: configuracao.limiteAlertaImediato, pesos: configuracao.pesos }).from(configuracao).where(eq(configuracao.empresaId, empresaId));
  const ed = { ...l.e, bruto: undefined }; // o JSON bruto da fonte não vai para a tela
  return {
    edital: { ...ed, orgao: l.orgao, cidade: l.cidade, dispensa: ed.modalidade === DISPENSA },
    ranking: { nota: Number(l.r.nota), criterios: l.r.criterios, eliminado: l.r.eliminado, motivoEliminacao: l.r.motivoEliminacao, chegouEm: l.r.criadoEm },
    classificacao: cl ? { cnaes: cl.cnaes, tipo: cl.tipo, loteMisto: cl.loteMisto, motivo: cl.motivo } : null,
    cnaesPorTermo: tr?.cnaesPorTermo ?? [],
    itens,
    ficha: fi ? { dados: fi.dados, modelo: fi.modelo, geradaEm: fi.criadoEm } : null,
    arquivos,
    feedback: { atual: historico[0]?.valor ?? null, historico },
    config: { corteFicha: cfg?.corte ?? 60, limiteAlertaImediato: cfg?.imediato ?? 80, pesos: cfg?.pesos ?? {} },
  };
}

/** Remove o último feedback (desfazer, ou trazer de volta um descartado). */
export async function desfazerFeedback(db: Db, editalId: number, empresaId: number) {
  await db.execute(sql`delete from feedback where id = (select id from feedback where edital_id = ${editalId} and empresa_id = ${empresaId} order by id desc limit 1)`);
}

/** A chave do arquivo no armazenamento, se ele é de um edital do ranking da empresa. */
export async function arquivoDaEmpresa(db: Db, arquivoId: number, empresaId: number) {
  const [a] = await db
    .select({ chave: editalArquivo.chaveArmazenamento, titulo: editalArquivo.titulo })
    .from(editalArquivo)
    .innerJoin(ranking, and(eq(ranking.editalId, editalArquivo.editalId), eq(ranking.empresaId, empresaId)))
    .where(eq(editalArquivo.id, arquivoId));
  return a?.chave ? { chave: a.chave, titulo: a.titulo } : null;
}

/** Coletas, diários, custo de IA e alertas do sistema para a tela Saúde. */
export async function saudeDoPainel(db: Db, empresaId: number) {
  const coletas = await db.execute(sql`select id, fonte, tipo_job, paginas, novos, atualizados, duracao_ms, sucesso, criado_em from execucao_coleta order by id desc limit 15`);
  const diarios = await db
    .select({ id: fonteDiario.id, url: fonteDiario.url, formato: fonteDiario.formato, ativo: fonteDiario.ativo, cidade: municipio.nome, ultimaEdicaoEm: fonteDiario.ultimaEdicaoEm, ultimaLeituraEm: fonteDiario.ultimaLeituraEm, falhasSeguidas: fonteDiario.falhasSeguidas })
    .from(fonteDiario)
    .leftJoin(municipio, eq(municipio.codigoIbge, fonteDiario.municipioIbge))
    .where(eq(fonteDiario.empresaId, empresaId))
    .orderBy(fonteDiario.id);
  const porDia = await db.execute(sql`
    select to_char((criado_em at time zone 'America/Bahia')::date, 'YYYY-MM-DD') as dia, sum(custo_usd)::text as usd
    from chamada_ia where (empresa_id = ${empresaId} or empresa_id is null) and criado_em > now() - interval '30 days'
    group by 1 order by 1`);
  const [mes] = (await db.execute(sql`
    select coalesce(sum(custo_usd), 0)::text as usd from chamada_ia
    where (empresa_id = ${empresaId} or empresa_id is null)
      and date_trunc('month', criado_em at time zone 'America/Bahia') = date_trunc('month', now() at time zone 'America/Bahia')`)).rows as { usd: string }[];
  const [cfg] = await db.select({ teto: configuracao.tetoCustoIaDia }).from(configuracao).where(eq(configuracao.empresaId, empresaId));
  const sistema = await db.select({ id: alerta.id, situacao: alerta.situacao, payload: alerta.payload, criadoEm: alerta.criadoEm }).from(alerta).where(and(eq(alerta.empresaId, empresaId), eq(alerta.tipo, "sistema"))).orderBy(desc(alerta.id)).limit(20);
  const [hoje] = (await db.execute(sql`
    select count(*)::int as n from alerta
    where empresa_id = ${empresaId} and situacao = 'enviado' and (enviado_em at time zone 'America/Bahia')::date = (now() at time zone 'America/Bahia')::date`)).rows as { n: number }[];
  const dias = porDia.rows as { dia: string; usd: string }[];
  const diaHoje = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bahia" }).format(new Date());
  return {
    coletas: coletas.rows,
    diarios,
    custo: { hojeUsd: dias.find((d) => d.dia === diaHoje)?.usd ?? "0", mesUsd: mes?.usd ?? "0", tetoDiaUsd: cfg?.teto ?? "0", porDia: dias },
    alertasSistema: sistema,
    alertasEnviadosHoje: hoje?.n ?? 0,
    relevanciaTopo: await relevanciaDoTopo(db, empresaId),
  };
}
