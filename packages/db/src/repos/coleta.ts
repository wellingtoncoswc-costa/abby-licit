import { inArray, sql } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { configuracao, edital, municipio } from "../schema/index.js";

/** Códigos IBGE que existem na tabela `municipio` (a FK de `edital.municipio_ibge` só aceita estes). */
export async function codigosMunicipio(db: Db): Promise<Set<number>> {
  const linhas = await db.select({ codigo: municipio.codigoIbge }).from(municipio);
  return new Set(linhas.map((l) => l.codigo));
}

export async function marcarPropostaAberta(db: Db, ids: number[]) {
  if (ids.length === 0) return;
  await db.update(edital).set({ propostaAbertaEm: sql`now()` }).where(inArray(edital.id, ids));
}

/** Coleta é global: vale a união das modalidades de todas as empresas e o menor intervalo de dispensas. */
export async function configuracaoDeColeta(db: Db) {
  const todas = await db.select().from(configuracao);
  if (todas.length === 0) return { modalidades: [4, 6, 8, 12], intervaloDispensasMin: 30 };
  return {
    modalidades: [...new Set(todas.flatMap((c) => c.modalidades))].sort((a, b) => a - b),
    intervaloDispensasMin: Math.min(...todas.map((c) => c.intervaloDispensasMin)),
  };
}
