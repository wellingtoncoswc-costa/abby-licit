import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import type { EntradaRanking } from "@abby-licit/core";
import type { Db } from "../cliente.js";
import { classificacao, configuracao, edital, editalItem, empresa, empresaCnae, execucaoColeta, ficha, municipio, ranking } from "../schema/index.js";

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


/** Tudo o que o ranking lê de um edital para uma empresa, ou nulo se ainda não há classificação. */
export async function dadosParaRanking(db: Db, editalId: number, empresaId: number) {
  const [linha] = await db
    .select({ e: edital, m: municipio })
    .from(edital)
    .leftJoin(municipio, eq(municipio.codigoIbge, edital.municipioIbge))
    .where(eq(edital.id, editalId));
  const [emp] = await db
    .select({ e: empresa, c: configuracao, m: municipio })
    .from(empresa)
    .innerJoin(configuracao, eq(configuracao.empresaId, empresa.id))
    .leftJoin(municipio, eq(municipio.codigoIbge, empresa.municipioBaseIbge))
    .where(eq(empresa.id, empresaId));
  const [cl] = await db
    .select({ cnaes: classificacao.cnaes })
    .from(classificacao)
    .where(and(eq(classificacao.editalId, editalId), eq(classificacao.empresaId, empresaId)))
    .orderBy(desc(classificacao.atualizadoEm), desc(classificacao.id))
    .limit(1);
  if (!linha || !emp || !cl) return null;
  const itens = await db.select({ beneficioMeEpp: editalItem.beneficioMeEpp }).from(editalItem).where(eq(editalItem.editalId, editalId));
  const cnaes = await db.select({ codigo: empresaCnae.codigo, tipo: empresaCnae.tipo }).from(empresaCnae).where(eq(empresaCnae.empresaId, empresaId));
  const [fi] = await db.select({ dados: ficha.dados }).from(ficha).where(and(eq(ficha.editalId, editalId), eq(ficha.nivel, "resumida")));
  const visita = (fi?.dados as { exigencias?: { visita_tecnica?: { obrigatoria?: boolean } | null } } | undefined)?.exigencias?.visita_tecnica;
  const { e, m } = linha;
  const { e: eEmp, c, m: base } = emp;
  const entrada: EntradaRanking = {
    edital: {
      modalidade: e.modalidade,
      valorEstimado: e.valorEstimado,
      sigiloso: e.sigiloso,
      dataEncerramento: e.dataEncerramento,
      municipio: m ? { latitude: m.latitude, longitude: m.longitude } : null,
      itens,
    },
    cnaes: cl.cnaes,
    empresa: {
      porte: eEmp.porte,
      valorMin: eEmp.valorMin,
      valorMax: eEmp.valorMax,
      base: { latitude: base?.latitude ?? null, longitude: base?.longitude ?? null },
      raioKm: eEmp.raioKm,
      atendeFora: eEmp.atendeFora,
      tipoCnae: Object.fromEntries(cnaes.map((x) => [x.codigo, x.tipo])),
    },
    config: { pesos: c.pesos, tetoMeEpp: c.tetoMeEpp, faixasFrete: c.faixasFrete },
    visitaTecnicaObrigatoria: visita?.obrigatoria === true,
  };
  return { entrada, modalidade: e.modalidade, corteFicha: c.corteFicha, limiteAlertaImediato: c.limiteAlertaImediato };
}

/** Rankings calculados antes da última mudança de configuração, de editais ainda abertos: precisam de novo cálculo. */
export const rankingsDesatualizados = (db: Db) =>
  db
    .select({ editalId: ranking.editalId, empresaId: ranking.empresaId })
    .from(ranking)
    .innerJoin(configuracao, eq(configuracao.empresaId, ranking.empresaId))
    .innerJoin(edital, eq(edital.id, ranking.editalId))
    .where(and(lt(ranking.calculadoEm, configuracao.atualizadoEm), or(isNull(edital.dataEncerramento), gt(edital.dataEncerramento, sql`now()`))));
