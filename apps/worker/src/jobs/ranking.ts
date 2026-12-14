import { calcularRanking } from "@abby-licit/core";
import { dadosParaRanking, rankingsDesatualizados, salvarRanking, type Db } from "@abby-licit/db";

const DISPENSA = 8;

export interface JobEdital {
  editalId: number;
  empresaId: number;
}

export interface DepsRanking {
  db: Db;
  enfileirarFicha: (j: JobEdital) => Promise<void>;
  enfileirarAlerta: (j: JobEdital & { nota: number }) => Promise<void>;
  log?: (msg: string) => void;
  agora?: () => Date;
}

/** Calcula e grava a nota; passando do corte pede a ficha, e do limite (ou dispensa com encaixe) pede o alerta imediato. */
export async function calcularEdital(deps: DepsRanking, { editalId, empresaId }: JobEdital) {
  const { db, agora = () => new Date() } = deps;
  const d = await dadosParaRanking(db, editalId, empresaId);
  if (!d) return null; // ainda sem classificação: o job de classificação enfileira de novo ao terminar
  const r = calcularRanking(d.entrada, agora());
  await salvarRanking(db, {
    editalId,
    empresaId,
    nota: r.nota.toFixed(2),
    criterios: r.criterios,
    eliminado: r.eliminado,
    motivoEliminacao: r.motivoEliminacao,
  });
  if (r.eliminado) deps.log?.(`edital ${editalId} eliminado para a empresa ${empresaId}: ${r.motivoEliminacao}`);
  else {
    // Os jobIds das filas repetem o par edital/empresa, então recalcular não duplica ficha nem alerta.
    if (r.nota >= d.corteFicha) await deps.enfileirarFicha({ editalId, empresaId });
    if (r.nota >= d.limiteAlertaImediato || d.modalidade === DISPENSA) await deps.enfileirarAlerta({ editalId, empresaId, nota: r.nota });
  }
  return r;
}

/** Refaz as notas feitas antes da última mudança de configuração (pesos, teto, faixas). */
export async function recalcularDesatualizados(deps: DepsRanking) {
  const lista = await rankingsDesatualizados(deps.db);
  for (const j of lista) await calcularEdital(deps, j);
  return { recalculados: lista.length };
}
