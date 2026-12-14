import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { classificacao, configuracao, edital, editalItem, empresaCnae, loteIa, municipio, orgao } from "../schema/index.js";

/** O que o prompt de classificação lê do edital, mais modalidade e encerramento para decidir o caminho. */
export async function editalParaClassificacao(db: Db, editalId: number) {
  const [linha] = await db
    .select({ e: edital, orgao: orgao.razaoSocial, mun: municipio.nome, munUf: municipio.uf })
    .from(edital)
    .leftJoin(orgao, eq(orgao.id, edital.orgaoId))
    .leftJoin(municipio, eq(municipio.codigoIbge, edital.municipioIbge))
    .where(eq(edital.id, editalId));
  if (!linha) return null;
  const itens = await db
    .select({ descricao: editalItem.descricao })
    .from(editalItem)
    .where(eq(editalItem.editalId, editalId))
    .orderBy(editalItem.numero);
  const { e } = linha;
  return {
    id: e.id,
    modalidade: e.modalidade,
    dataEncerramento: e.dataEncerramento,
    valorEstimado: e.sigiloso ? null : e.valorEstimado,
    objeto: e.objeto,
    informacaoComplementar: e.informacaoComplementar,
    orgao: linha.orgao,
    local: linha.mun ? `${linha.mun}/${linha.munUf}` : e.uf,
    itens: itens.map((i) => i.descricao),
  };
}

/** CNAEs da empresa (para o prompt e o schema) e se ela usa o caminho em lote. */
export async function perfilClassificacao(db: Db, empresaId: number) {
  const cnaes = await db
    .select({ codigo: empresaCnae.codigo, descricao: empresaCnae.descricao, tipo: empresaCnae.tipo })
    .from(empresaCnae)
    .where(eq(empresaCnae.empresaId, empresaId))
    .orderBy(empresaCnae.codigo);
  const [c] = await db.select({ usarLote: configuracao.usarLote }).from(configuracao).where(eq(configuracao.empresaId, empresaId));
  return { cnaes, usarLote: c?.usarLote ?? false };
}

export async function existeClassificacao(db: Db, editalId: number, empresaId: number, hash: string) {
  const r = await db.query.classificacao.findFirst({
    columns: { id: true },
    where: and(eq(classificacao.editalId, editalId), eq(classificacao.empresaId, empresaId), eq(classificacao.hashEntrada, hash)),
  });
  return r !== undefined;
}

export type LoteNovo = Omit<typeof loteIa.$inferInsert, "id" | "lidoEm">;

export const registrarLote = (db: Db, l: LoteNovo) => db.insert(loteIa).values(l);
export const lotesPendentes = (db: Db) => db.select().from(loteIa).where(isNull(loteIa.lidoEm)).orderBy(loteIa.id);
export const marcarLoteLido = (db: Db, id: number) => db.update(loteIa).set({ lidoEm: new Date() }).where(eq(loteIa.id, id));
