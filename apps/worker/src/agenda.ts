import { configuracaoDeColeta, type Db } from "@abby-licit/db";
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
}
