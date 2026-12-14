import { and, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import type { EditalAlerta } from "@abby-licit/core";
import type { Db } from "../cliente.js";
import { alerta, configuracao, edital, feedback, municipio, orgao, ranking } from "../schema/index.js";

export type TipoAlerta = (typeof alerta.$inferSelect)["tipo"];
export type ValorFeedback = (typeof feedback.$inferInsert)["valor"];

/** Empresas com chat do Telegram configurado. */
export const empresasComDestino = (db: Db) =>
  db
    .select({ empresaId: configuracao.empresaId, chatId: configuracao.telegramChatId, horaResumo: configuracao.horaResumo, corteFicha: configuracao.corteFicha })
    .from(configuracao)
    .where(sql`${configuracao.telegramChatId} is not null and ${configuracao.telegramChatId} <> ''`);

export async function destinoDaEmpresa(db: Db, empresaId: number) {
  const [d] = await empresasComDestino(db).then((l) => l.filter((x) => x.empresaId === empresaId));
  return d ?? null;
}

/** A empresa dona do chat, ou nulo: só ela pode mandar comandos. */
export async function empresaDoChat(db: Db, chatId: string) {
  const [l] = await db.select({ empresaId: configuracao.empresaId }).from(configuracao).where(eq(configuracao.telegramChatId, chatId));
  return l?.empresaId ?? null;
}

/** O edital com a nota e os motivos do ranking, no formato dos textos do alerta. */
export async function editalParaAlerta(db: Db, editalId: number, empresaId: number): Promise<EditalAlerta | null> {
  const [l] = await db
    .select({ e: edital, orgao: orgao.razaoSocial, cidade: municipio.nome, uf: municipio.uf, nota: ranking.nota, criterios: ranking.criterios })
    .from(edital)
    .innerJoin(ranking, and(eq(ranking.editalId, edital.id), eq(ranking.empresaId, empresaId)))
    .leftJoin(orgao, eq(orgao.id, edital.orgaoId))
    .leftJoin(municipio, eq(municipio.codigoIbge, edital.municipioIbge))
    .where(eq(edital.id, editalId));
  if (!l) return null;
  return {
    id: l.e.id,
    nota: Number(l.nota),
    orgao: l.orgao,
    cidade: l.cidade,
    uf: l.uf ?? l.e.uf,
    objeto: l.e.objeto,
    valor: l.e.valorEstimado,
    sigiloso: l.e.sigiloso,
    modalidade: l.e.modalidade,
    dataEncerramento: l.e.dataEncerramento,
    link: l.e.linkPortal,
    motivos: Object.values(l.criterios).map((c) => c.motivo),
  };
}

/** Já saiu (ou está saindo) alerta deste tipo para este edital? `chave` separa avisos do mesmo tipo (prazo de 3 dias e de 1 dia). */
export async function jaAvisado(db: Db, empresaId: number, tipo: TipoAlerta, editalId: number, chave?: string) {
  const [r] = await db
    .select({ id: alerta.id })
    .from(alerta)
    .where(
      and(
        eq(alerta.empresaId, empresaId),
        eq(alerta.tipo, tipo),
        ne(alerta.situacao, "falhou"),
        sql`${editalId} = any(${alerta.editais})`,
        chave ? sql`${alerta.payload}->>'chave' = ${chave}` : undefined,
      ),
    )
    .limit(1);
  return r !== undefined;
}

export async function criarAlerta(db: Db, a: { empresaId: number; tipo: TipoAlerta; editais: number[]; payload?: unknown }) {
  const [r] = await db.insert(alerta).values({ ...a, situacao: "pendente" }).returning({ id: alerta.id });
  return r!.id;
}

export const marcarAlertaEnviado = (db: Db, id: number) => db.update(alerta).set({ situacao: "enviado", enviadoEm: new Date(), erro: null }).where(eq(alerta.id, id));
export const marcarAlertaFalhou = (db: Db, id: number, erro: string) => db.update(alerta).set({ situacao: "falhou", erro }).where(eq(alerta.id, id));

/** Avisos do sistema esperando envio (criados pela vigilância dos diários e pelo monitoramento). */
export const sistemaPendentes = (db: Db) => db.select().from(alerta).where(and(eq(alerta.tipo, "sistema"), eq(alerta.situacao, "pendente"))).orderBy(alerta.id);

export async function ultimoResumo(db: Db, empresaId: number) {
  const [r] = await db
    .select({ enviadoEm: alerta.enviadoEm, editais: alerta.editais })
    .from(alerta)
    .where(and(eq(alerta.empresaId, empresaId), eq(alerta.tipo, "resumo"), eq(alerta.situacao, "enviado")))
    .orderBy(desc(alerta.enviadoEm))
    .limit(1);
  return r ?? null;
}

/**
 * Os melhores editais ainda não resumidos: nota de corte ou mais, não eliminados, abertos, criados no ranking depois de `desde`,
 * sem feedback de descarte e fora de resumos anteriores.
 */
export async function melhoresParaResumo(db: Db, empresaId: number, desde: Date, corte: number, limite: number) {
  const l = await db
    .select({ editalId: ranking.editalId })
    .from(ranking)
    .innerJoin(edital, eq(edital.id, ranking.editalId))
    .where(
      and(
        eq(ranking.empresaId, empresaId),
        eq(ranking.eliminado, false),
        sql`${ranking.nota} >= ${corte}`,
        gt(ranking.criadoEm, desde),
        or(isNull(edital.dataEncerramento), gt(edital.dataEncerramento, sql`now()`)),
        isNull(edital.vinculadoA),
        sql`not exists (select 1 from ${feedback} f where f.edital_id = ${ranking.editalId} and f.empresa_id = ${empresaId} and f.valor in ('descartado', 'nao_serve'))`,
        sql`not exists (select 1 from ${alerta} a where a.empresa_id = ${empresaId} and a.tipo = 'resumo' and a.situacao = 'enviado' and ${ranking.editalId} = any(a.editais))`,
      ),
    )
    .orderBy(desc(ranking.nota))
    .limit(limite);
  return l.map((x) => x.editalId);
}

export async function registrarFeedback(db: Db, f: { editalId: number; empresaId: number; valor: ValorFeedback; usuarioId?: number }) {
  await db.insert(feedback).values(f);
}

/** Editais cujo último feedback é "serve" e que ainda encerram nos próximos `dias` dias. */
export async function marcadosServeAbertos(db: Db, empresaId: number, dias: number) {
  const r = await db.execute(sql`
    select e.id as "editalId" from edital e
    join (select distinct on (edital_id) edital_id, valor from feedback where empresa_id = ${empresaId} order by edital_id, id desc) f on f.edital_id = e.id
    where f.valor = 'serve' and e.data_encerramento > now() and e.data_encerramento <= now() + make_interval(days => ${dias})`);
  return (r.rows as { editalId: number }[]).map((x) => x.editalId);
}

/** Alerta de sistema identificado por `chave`; não repete a mesma chave para a empresa dentro de `horas` horas. Devolve se criou. */
export async function alertarSistema(db: Db, empresaId: number, chave: string, mensagem: string, horas = 24) {
  const [repetido] = await db
    .select({ id: alerta.id })
    .from(alerta)
    .where(
      and(
        eq(alerta.empresaId, empresaId),
        eq(alerta.tipo, "sistema"),
        sql`${alerta.payload}->>'chave' = ${chave}`,
        gt(alerta.criadoEm, sql`now() - make_interval(hours => ${horas})`),
      ),
    )
    .limit(1);
  if (repetido) return false;
  await db.insert(alerta).values({ empresaId, tipo: "sistema", payload: { chave, mensagem } });
  return true;
}

/** Quando a última coleta do PNCP terminou com sucesso. */
export async function ultimaColetaComSucesso(db: Db) {
  // Em milissegundos: a consulta crua devolve timestamp como texto.
  const [r] = (await db.execute(sql`select (extract(epoch from max(criado_em)) * 1000)::float8 as ms from execucao_coleta where sucesso`)).rows as { ms: number | null }[];
  return r?.ms != null ? new Date(r.ms) : null;
}

export async function empresasComConfiguracao(db: Db) {
  return (await db.select({ empresaId: configuracao.empresaId }).from(configuracao)).map((x) => x.empresaId);
}
