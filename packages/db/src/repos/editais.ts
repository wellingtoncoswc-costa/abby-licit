import { getTableColumns, sql } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { edital, editalItem } from "../schema/index.js";

export type EditalNovo = typeof edital.$inferInsert;
export type ItemNovo = Omit<typeof editalItem.$inferInsert, "editalId">;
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

/** Grava pela chave (fonte, chave_fonte); só atualiza quando `hash_conteudo` muda. */
export async function upsertEdital(
  db: Db,
  e: EditalNovo,
): Promise<{ id: number; resultado: ResultadoUpsert }> {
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
