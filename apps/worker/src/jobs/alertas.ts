import {
  enviarMensagem,
  montarAvisoSistema,
  montarDispensa,
  montarImediato,
  montarPrazo,
  montarResumo,
  MAX_RESUMO,
  type DepsTelegram,
  type EditalAlerta,
} from "@abby-licit/core";
import {
  criarAlerta,
  destinoDaEmpresa,
  editalParaAlerta,
  empresasComDestino,
  jaAvisado,
  marcadosServeAbertos,
  marcarAlertaEnviado,
  marcarAlertaFalhou,
  melhoresParaResumo,
  sistemaPendentes,
  ultimoResumo,
  type Db,
  type TipoAlerta,
} from "@abby-licit/db";

const DIA_MS = 86_400_000;
const DISPENSA = 8;
/** Avisos de prazo: 3 dias e 1 dia antes do encerramento dos editais marcados como "serve". */
const DIAS_DE_AVISO = [3, 1];

export interface DepsAlertas {
  db: Db;
  telegram: DepsTelegram;
  log?: (msg: string) => void;
  agora?: () => Date;
}

export type EstadoAlerta = "enviado" | "sem-destino" | "repetido" | "sem-dados";

/** Grava o alerta como pendente, envia e marca o resultado; falha de envio fica registrada e sobe para o BullMQ tentar de novo. */
async function enviar(deps: DepsAlertas, chatId: string, a: { empresaId: number; tipo: TipoAlerta; editais: number[]; payload?: unknown }, texto: string) {
  const id = await criarAlerta(deps.db, a);
  try {
    await enviarMensagem(deps.telegram, chatId, texto);
  } catch (e) {
    await marcarAlertaFalhou(deps.db, id, (e as Error).message);
    throw e;
  }
  await marcarAlertaEnviado(deps.db, id);
}

/** Alerta de um edital que o ranking mandou avisar: dispensa nova ou nota acima do limite. Nunca repete o mesmo edital no mesmo tipo. */
export async function alertaImediato(deps: DepsAlertas, { editalId, empresaId }: { editalId: number; empresaId: number }): Promise<EstadoAlerta> {
  const destino = await destinoDaEmpresa(deps.db, empresaId);
  if (!destino?.chatId) return "sem-destino";
  const e = await editalParaAlerta(deps.db, editalId, empresaId);
  if (!e) return "sem-dados";
  const tipo: TipoAlerta = e.modalidade === DISPENSA ? "dispensa" : "imediato";
  if (await jaAvisado(deps.db, empresaId, tipo, editalId)) return "repetido";
  await enviar(deps, destino.chatId, { empresaId, tipo, editais: [editalId] }, tipo === "dispensa" ? montarDispensa(e) : montarImediato(e));
  return "enviado";
}

/** Os melhores editais novos desde o último resumo. Sem nenhum, não manda nada. */
export async function resumoDiario(deps: DepsAlertas, empresaId: number): Promise<EstadoAlerta> {
  const { db, agora = () => new Date() } = deps;
  const destino = await destinoDaEmpresa(db, empresaId);
  if (!destino?.chatId) return "sem-destino";
  const desde = (await ultimoResumo(db, empresaId))?.enviadoEm ?? new Date(agora().getTime() - DIA_MS);
  const ids = await melhoresParaResumo(db, empresaId, desde, destino.corteFicha, MAX_RESUMO);
  const editais = (await Promise.all(ids.map((id) => editalParaAlerta(db, id, empresaId)))).filter((e): e is EditalAlerta => e !== null);
  if (editais.length === 0) return "sem-dados";
  // A ordem dos ids é a numeração que os comandos "detalhes N", "serve N" e "descartar N" usam.
  await enviar(deps, destino.chatId, { empresaId, tipo: "resumo", editais: editais.map((e) => e.id) }, montarResumo(editais, agora()));
  return "enviado";
}

/** Editais marcados "serve" que encerram em 3 dias ou em 1 dia. */
export async function avisosDePrazo(deps: DepsAlertas) {
  const { db, agora = () => new Date() } = deps;
  let enviados = 0;
  for (const d of await empresasComDestino(db)) {
    for (const editalId of await marcadosServeAbertos(db, d.empresaId, Math.max(...DIAS_DE_AVISO))) {
      const e = await editalParaAlerta(db, editalId, d.empresaId);
      if (!e?.dataEncerramento) continue;
      const dias = Math.ceil((e.dataEncerramento.getTime() - agora().getTime()) / DIA_MS);
      if (!DIAS_DE_AVISO.includes(dias)) continue;
      const chave = `prazo-${dias}`;
      if (await jaAvisado(db, d.empresaId, "prazo", editalId, chave)) continue;
      await enviar(deps, d.chatId!, { empresaId: d.empresaId, tipo: "prazo", editais: [editalId], payload: { chave } }, montarPrazo(e, dias));
      enviados++;
    }
  }
  return { enviados };
}

/** Avisos do sistema (vigilância dos diários, custo, coleta parada) que ainda não saíram. */
export async function avisosDoSistema(deps: DepsAlertas) {
  let enviados = 0;
  for (const a of await sistemaPendentes(deps.db)) {
    const destino = await destinoDaEmpresa(deps.db, a.empresaId);
    if (!destino?.chatId) continue; // fica pendente até a empresa configurar o chat
    const mensagem = (a.payload as { mensagem?: string } | null)?.mensagem ?? "Há um aviso do sistema; veja o painel.";
    try {
      await enviarMensagem(deps.telegram, destino.chatId, montarAvisoSistema(mensagem));
    } catch (e) {
      await marcarAlertaFalhou(deps.db, a.id, (e as Error).message);
      deps.log?.(`aviso do sistema ${a.id} não saiu: ${(e as Error).message}`);
      continue;
    }
    await marcarAlertaEnviado(deps.db, a.id);
    enviados++;
  }
  return { enviados };
}
