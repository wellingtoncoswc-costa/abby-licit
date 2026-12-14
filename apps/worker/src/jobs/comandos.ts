import { interpretarComando, lerAtualizacoes, montarDetalhes, enviarMensagem, escapar, TEXTO_AJUDA, type DepsTelegram } from "@abby-licit/core";
import { editalParaAlerta, empresaDoChat, registrarFeedback, ultimoResumo, type Db } from "@abby-licit/db";

export interface DepsComandos {
  db: Db;
  telegram: DepsTelegram;
  log?: (msg: string) => void;
}

const ESPERA_ERRO_MS = 5_000;
const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A resposta (HTML) para uma mensagem recebida, ou nulo quando não há o que responder. Só o chat configurado manda comandos. */
export async function tratarMensagem(deps: DepsComandos, chatId: string, texto: string | undefined): Promise<string | null> {
  const { db } = deps;
  const cmd = interpretarComando(texto);
  const empresaId = await empresaDoChat(db, chatId);
  if (empresaId === null) {
    // Quem ainda não configurou precisa descobrir o próprio id para colar em Configurações.
    return cmd?.comando === "start" ? `<b>abby licit</b>\nO id deste chat é <code>${escapar(chatId)}</code>. Cole em Configurações > Alertas para receber os avisos.` : null;
  }
  if (!cmd) return null;
  if (cmd.comando === "ajuda" || cmd.comando === "start") return TEXTO_AJUDA;

  const resumo = await ultimoResumo(db, empresaId);
  if (!resumo) return "Ainda não enviei nenhum resumo.";
  const editalId = cmd.n === null ? undefined : resumo.editais[cmd.n - 1];
  if (editalId === undefined) return `Não achei o edital${cmd.n === null ? "" : ` ${cmd.n}`} no último resumo.\n\n${TEXTO_AJUDA}`;

  if (cmd.comando === "detalhes") {
    const e = await editalParaAlerta(db, editalId, empresaId);
    return e ? montarDetalhes(e) : "Esse edital não está mais no ranking.";
  }
  const valor = cmd.comando === "serve" ? "serve" : "descartado";
  await registrarFeedback(db, { editalId, empresaId, valor });
  return cmd.comando === "serve" ? `✅ Edital ${cmd.n} marcado como relevante. Aviso de prazo 3 dias e 1 dia antes de encerrar.` : `✅ Edital ${cmd.n} descartado.`;
}

/** Fica esperando comandos (long polling) até o sinal de parada. O `offset` fica só na memória: um comando repetido após reinício é idempotente. */
export async function ouvirComandos(deps: DepsComandos, sinal: AbortSignal) {
  const { log = () => {} } = deps;
  let offset: number | undefined;
  while (!sinal.aborted) {
    try {
      for (const u of await lerAtualizacoes(deps.telegram, offset)) {
        offset = u.update_id + 1; // antes de tratar: uma mensagem que quebra não trava a fila
        const chatId = u.message?.chat.id;
        if (chatId === undefined) continue;
        try {
          const resposta = await tratarMensagem(deps, String(chatId), u.message?.text);
          if (resposta) await enviarMensagem(deps.telegram, String(chatId), resposta);
        } catch (e) {
          log(`comando do Telegram falhou: ${(e as Error).message}`);
        }
      }
    } catch (e) {
      log(`leitura do Telegram falhou: ${(e as Error).message}`);
      await dormir(ESPERA_ERRO_MS);
    }
  }
}
