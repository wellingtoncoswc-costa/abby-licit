import { sql } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { classificacao, execucaoColeta, ranking } from "../schema/index.js";

export type ClassificacaoNova = typeof classificacao.$inferInsert;
export type RankingNovo = typeof ranking.$inferInsert;
export type ExecucaoColetaNova = typeof execucaoColeta.$inferInsert;

export const obterConfiguracao = (db: Db, empresaId: number) =>
  db.query.configuracao.findFirst({ where: (t, { eq }) => eq(t.empresaId, empresaId) });

export async function salvarClassificacao(db: Db, c: ClassificacaoNova) {
  const [r] = await db
    .insert(classificacao)
    .values(c)
    .onConflictDoUpdate({
      target: [classificacao.editalId, classificacao.empresaId, classificacao.hashEntrada],
      set: {
        cnaes: c.cnaes,
        tipo: c.tipo,
        loteMisto: c.loteMisto,
        motivo: c.motivo,
        modelo: c.modelo,
        chamadaIaId: c.chamadaIaId,
        atualizadoEm: sql`now()`,
      },
    })
    .returning({ id: classificacao.id });
  return r!.id;
}

export async function salvarRanking(db: Db, r: RankingNovo) {
  await db
    .insert(ranking)
    .values(r)
    .onConflictDoUpdate({
      target: [ranking.editalId, ranking.empresaId],
      set: {
        nota: r.nota,
        criterios: r.criterios,
        eliminado: r.eliminado,
        motivoEliminacao: r.motivoEliminacao,
        calculadoEm: sql`now()`,
        atualizadoEm: sql`now()`,
      },
    });
}

export async function registrarExecucaoColeta(db: Db, e: ExecucaoColetaNova) {
  const [r] = await db.insert(execucaoColeta).values(e).returning({ id: execucaoColeta.id });
  return r!.id;
}

