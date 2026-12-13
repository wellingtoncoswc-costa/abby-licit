import { and, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { edital, editalItem, orgao } from "../schema/index.js";

export type EditalNovo = typeof edital.$inferInsert;
export type ItemNovo = Omit<typeof editalItem.$inferInsert, "editalId">;
export type OrgaoNovo = typeof orgao.$inferInsert;
export type ResultadoUpsert = "novo" | "atualizado" | "igual";

const excluded = (coluna: string) => sql.raw(`excluded."${coluna}"`);

/** Atualiza só as colunas dadas pelo `excluded` do INSERT. */
function setDeExcluded(tabela: Parameters<typeof getTableColumns>[0], fora: string[]) {
  const set: Record<string, unknown> = {};
  for (const [chave, col] of Object.entries(getTableColumns(tabela))) {
    if (!fora.includes(chave)) set[chave] = excluded(col.name);
  }
  return set;
}

/** Grava o órgão pelo CNPJ e devolve o id. */
export async function upsertOrgao(db: Db, o: OrgaoNovo): Promise<number> {
  const [linha] = await db
    .insert(orgao)
    .values(o)
    .onConflictDoUpdate({
      target: orgao.cnpj,
      set: { ...setDeExcluded(orgao, ["id", "cnpj", "criadoEm", "atualizadoEm"]), atualizadoEm: sql`now()` },
    })
    .returning({ id: orgao.id });
  return linha!.id;
}

/**
 * Grava pela chave (fonte, chave_fonte); só atualiza quando `hash_conteudo` muda. Com `o`, grava o
 * órgão antes e liga o edital a ele (inclusive editais antigos que ainda não tinham órgão).
 */
export async function upsertEdital(
  db: Db,
  e: EditalNovo,
  o?: OrgaoNovo,
): Promise<{ id: number; resultado: ResultadoUpsert }> {
  if (o) e = { ...e, orgaoId: await upsertOrgao(db, o) };
  const [linha] = await db
    .insert(edital)
    .values(e)
    .onConflictDoUpdate({
      target: [edital.fonte, edital.chaveFonte],
      set: {
        ...setDeExcluded(edital, ["id", "fonte", "chaveFonte", "criadoEm", "atualizadoEm"]),
        atualizadoEm: sql`now()`,
      },
      setWhere: sql`${edital.hashConteudo} is distinct from excluded."hash_conteudo"`,
    })
    .returning({ id: edital.id, novo: sql<boolean>`(xmax = 0)` });
  if (linha) return { id: linha.id, resultado: linha.novo ? "novo" : "atualizado" };

  const existente = await db.query.edital.findFirst({
    columns: { id: true },
    where: (t, { and, eq }) => and(eq(t.fonte, e.fonte), eq(t.chaveFonte, e.chaveFonte)),
  });
  if (e.orgaoId) {
    await db.update(edital).set({ orgaoId: e.orgaoId }).where(and(eq(edital.id, existente!.id), isNull(edital.orgaoId)));
  }
  return { id: existente!.id, resultado: "igual" };
}

export async function upsertItens(db: Db, editalId: number, itens: ItemNovo[]) {
  if (itens.length === 0) return;
  await db
    .insert(editalItem)
    .values(itens.map((i) => ({ ...i, editalId })))
    .onConflictDoUpdate({
      target: [editalItem.editalId, editalItem.numero],
      set: {
        ...setDeExcluded(editalItem, ["id", "editalId", "numero", "criadoEm", "atualizadoEm"]),
        atualizadoEm: sql`now()`,
      },
    });
}
