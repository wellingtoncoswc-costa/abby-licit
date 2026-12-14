import { alertarSistema, empresasComConfiguracao, ultimaColetaComSucesso, type Db } from "@abby-licit/db";

const HORA_MS = 3_600_000;
/** Sem coleta bem-sucedida por este tempo, vira alerta de sistema. */
export const HORAS_SEM_COLETA = 3;

export interface DepsMonitoramento {
  db: Db;
  /** Quando este worker subiu: uma implantação nova não alerta antes de dar tempo de coletar. */
  inicio: Date;
  agora?: () => Date;
}

/** Alerta (uma vez por dia) quando a coleta do PNCP passa 3 horas sem sucesso. O custo e os diários têm alerta próprio (T10 e T14). */
export async function verificarColeta({ db, inicio, agora = () => new Date() }: DepsMonitoramento) {
  const ultima = await ultimaColetaComSucesso(db);
  const referencia = ultima && ultima > inicio ? ultima : inicio;
  const horas = (agora().getTime() - referencia.getTime()) / HORA_MS;
  if (horas < HORAS_SEM_COLETA) return { alertas: 0 };
  let alertas = 0;
  for (const empresaId of await empresasComConfiguracao(db)) {
    const mensagem = `A coleta do PNCP está há ${Math.floor(horas)} horas sem terminar com sucesso. Veja a tela Saúde e os logs do worker.`;
    if (await alertarSistema(db, empresaId, "coleta-parada", mensagem)) alertas++;
  }
  return { alertas };
}
