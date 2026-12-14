const BASE = "https://api.telegram.org";
const TENTATIVAS = 3;
const ESPERA_BASE_MS = 1000;

export interface DepsTelegram {
  token: string;
  fetch?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
}

export interface MensagemTelegram {
  chat: { id: number };
  text?: string;
}
export interface AtualizacaoTelegram {
  update_id: number;
  message?: MensagemTelegram;
}

export class ErroTelegram extends Error {
  constructor(mensagem: string, public status?: number) {
    super(mensagem);
    this.name = "ErroTelegram";
  }
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Chama um método da Bot API. O token vai na URL, então nenhuma mensagem de erro (nem log) pode citar a URL.
 * Tenta de novo em 429 (esperando o `retry_after` dito pelo Telegram) e em 5xx ou falha de rede (espera crescente).
 */
export async function chamarTelegram<T>(d: DepsTelegram, metodo: string, corpo: Record<string, unknown>, timeoutMs = 30_000): Promise<T> {
  const { fetch: buscar = fetch, esperar = dormir } = d;
  let ultimo = "sem resposta";
  for (let i = 0; i < TENTATIVAS; i++) {
    try {
      const resp = await buscar(`${BASE}/bot${d.token}/${metodo}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string; parameters?: { retry_after?: number } } | null;
      if (resp.ok && json?.ok) return json.result as T;
      ultimo = `HTTP ${resp.status}: ${json?.description ?? "sem descrição"}`;
      if (resp.status === 429) {
        await esperar((json?.parameters?.retry_after ?? 1) * 1000);
        continue;
      }
      if (resp.status < 500) throw new ErroTelegram(`${metodo} recusado (${ultimo})`, resp.status);
    } catch (e) {
      if (e instanceof ErroTelegram) throw e;
      ultimo = `falha de rede (${(e as Error).name})`;
    }
    await esperar(ESPERA_BASE_MS * 2 ** i);
  }
  throw new ErroTelegram(`${metodo} falhou depois de ${TENTATIVAS} tentativas (${ultimo})`);
}

/** Texto em HTML do Telegram (veja `escapar`); sem pré-visualização de link. Devolve o id da mensagem. */
export async function enviarMensagem(d: DepsTelegram, chatId: string, html: string): Promise<number> {
  const r = await chamarTelegram<{ message_id: number }>(d, "sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
  });
  return r.message_id;
}

/** Espera até `esperaS` segundos por mensagens novas; `offset` é o último `update_id` lido mais um. */
export function lerAtualizacoes(d: DepsTelegram, offset: number | undefined, esperaS = 25) {
  return chamarTelegram<AtualizacaoTelegram[]>(d, "getUpdates", { offset, timeout: esperaS, allowed_updates: ["message"] }, (esperaS + 10) * 1000);
}
