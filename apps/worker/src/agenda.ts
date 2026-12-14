import { configuracaoDeColeta, empresasComDestino, type Db } from "@abby-licit/db";
import type { Filas } from "./filas.js";

const HORA = 3_600_000;
const MIN = 60_000;
/** Dispensas têm prazo curto e rodam no intervalo da configuração; as demais modalidades, 4 vezes mais devagar. */
const FATOR_OUTRAS = 4;

/** Registra (ou atualiza) os jobs repetidos. Pode rodar de novo: o `upsert` troca o intervalo se ele mudou. */
export async function registrarAgenda(filas: Filas, db: Db) {
  const { intervaloDispensasMin } = await configuracaoDeColeta(db);
  await filas.coletaPublicadas.upsertJobScheduler("publicadas-hora-em-hora", { every: HORA }, { name: "publicadas", data: {} });
  await filas.coletaPropostas.upsertJobScheduler(
    "propostas-dispensas",
    { every: intervaloDispensasMin * MIN },
    { name: "propostas", data: { grupo: "dispensas" } },
  );
  await filas.coletaPropostas.upsertJobScheduler(
    "propostas-outras",
    { every: intervaloDispensasMin * FATOR_OUTRAS * MIN },
    { name: "propostas", data: { grupo: "outras" } },
  );
  // Lotes da IA ficam prontos em até 24 h; a leitura é barata e só toca os pendentes.
  await filas.classificacao.upsertJobScheduler("recolher-lotes", { every: 15 * MIN }, { name: "recolher-lotes", data: {} });
  // Mudou peso, teto ou faixa na configuração? Os rankings calculados antes dela são refeitos.
  // ponytail: sondagem a cada 10 min; a API pode enfileirar "recalcular" direto se precisar de efeito imediato.
  await filas.ranking.upsertJobScheduler("recalcular-rankings", { every: 10 * MIN }, { name: "recalcular", data: {} });
  await filas.diario.upsertJobScheduler("ler-diarios", { every: HORA }, { name: "ler-diarios", data: {} });
  // Resumo diário na hora de cada empresa (America/Bahia); prazos de hora em hora; avisos do sistema a cada 5 min.
  for (const d of await empresasComDestino(db)) {
    const [h, m] = d.horaResumo.split(":").map(Number);
    await filas.alerta.upsertJobScheduler(
      `resumo-${d.empresaId}`,
      { pattern: `${m} ${h} * * *`, tz: "America/Bahia" },
      { name: "resumo", data: { empresaId: d.empresaId } },
    );
  }
  await filas.alerta.upsertJobScheduler("prazos", { every: HORA }, { name: "prazos", data: {} });
  await filas.alerta.upsertJobScheduler("sistema", { every: 5 * MIN }, { name: "sistema", data: {} });
  // Coleta parada há 3 horas vira alerta de sistema.
  await filas.ranking.upsertJobScheduler("monitorar", { every: 10 * MIN }, { name: "monitorar", data: {} });
  // Segunda-feira, 3h em Bahia: sugestões de termos a partir do feedback da semana.
  await filas.ranking.upsertJobScheduler("sugerir-termos", { pattern: "0 3 * * 1", tz: "America/Bahia" }, { name: "sugerir-termos", data: {} });
}
