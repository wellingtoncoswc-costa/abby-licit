import { describe, expect, it } from "vitest";
import { chamarTelegram, enviarMensagem, ErroTelegram } from "../src/alertas/telegram.js";
import { interpretarComando } from "../src/alertas/comandos.js";
import { escapar, montarDetalhes, montarDispensa, montarPrazo, montarResumo, type EditalAlerta } from "../src/alertas/montar.js";

const TOKEN = "123456:SEGREDO-do-bot";
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });
const sem = async () => {};

const edital = (extra: Partial<EditalAlerta> = {}): EditalAlerta => ({
  id: 1,
  nota: 87.4,
  orgao: "Prefeitura de Itabela",
  cidade: "Itabela",
  uf: "BA",
  objeto: "Manutenção de computadores <urgente> & notebooks",
  valor: "45000.00",
  sigiloso: false,
  modalidade: 6,
  dataEncerramento: new Date("2026-12-20T12:00:00Z"),
  link: "https://exemplo.gov.br/edital/1",
  motivos: ["encaixe alto", "exclusiva ME/EPP"],
  ...extra,
});

describe("cliente do Telegram", () => {
  it("envia o texto em HTML ao chat e devolve o id da mensagem", async () => {
    const chamadas: { url: string; corpo: Record<string, unknown> }[] = [];
    const fetchFalso = (async (url: string, init: RequestInit) => {
      chamadas.push({ url, corpo: JSON.parse(init.body as string) });
      return json(200, { ok: true, result: { message_id: 77 } });
    }) as unknown as typeof fetch;
    expect(await enviarMensagem({ token: TOKEN, fetch: fetchFalso }, "999", "<b>oi</b>")).toBe(77);
    expect(chamadas[0]?.url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(chamadas[0]?.corpo).toMatchObject({ chat_id: "999", text: "<b>oi</b>", parse_mode: "HTML" });
  });

  it("429 espera o retry_after e tenta de novo; 5xx também", async () => {
    const respostas = [json(429, { ok: false, description: "Too Many Requests", parameters: { retry_after: 2 } }), json(502, {}), json(200, { ok: true, result: 1 })];
    const esperas: number[] = [];
    const fetchFalso = (async () => respostas.shift()!) as unknown as typeof fetch;
    const r = await chamarTelegram({ token: TOKEN, fetch: fetchFalso, esperar: async (ms) => void esperas.push(ms) }, "sendMessage", {});
    expect(r).toBe(1);
    expect(esperas).toEqual([2000, 2000]); // 429: o do Telegram; 502: 1 s × 2^1 (segunda tentativa)
  });

  it("erro do cliente (4xx) não repete, e o token nunca aparece na mensagem", async () => {
    let n = 0;
    const fetchFalso = (async () => (n++, json(403, { ok: false, description: "Forbidden: bot was blocked by the user" }))) as unknown as typeof fetch;
    const erro = (await chamarTelegram({ token: TOKEN, fetch: fetchFalso, esperar: sem }, "sendMessage", {}).catch((e) => e)) as ErroTelegram;
    expect(erro).toBeInstanceOf(ErroTelegram);
    expect(erro.status).toBe(403);
    expect(erro.message).toContain("blocked");
    expect(erro.message).not.toContain("SEGREDO");
    expect(n).toBe(1);
  });

  it("falha de rede esgota as tentativas sem vazar o token", async () => {
    const fetchFalso = (async () => {
      throw new TypeError(`fetch failed https://api.telegram.org/bot${TOKEN}/sendMessage`);
    }) as unknown as typeof fetch;
    const erro = (await chamarTelegram({ token: TOKEN, fetch: fetchFalso, esperar: sem }, "sendMessage", {}).catch((e) => e)) as ErroTelegram;
    expect(erro.message).toMatch(/3 tentativas/);
    expect(erro.message).not.toContain("SEGREDO");
  });
});

describe("textos dos alertas", () => {
  it("escapa o HTML do que vem do edital", () => {
    expect(escapar("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
    const t = montarDispensa(edital());
    expect(t).toContain("Manutenção de computadores &lt;urgente&gt; &amp; notebooks");
    expect(t).not.toContain("<urgente>");
  });

  it("o resumo numera os editais, mostra a hora de Bahia e lista os comandos", () => {
    const r = montarResumo([edital(), edital({ id: 2, nota: 70, sigiloso: true })], new Date("2026-12-14T10:30:00Z"));
    expect(r).toMatch(/^<b>abby licit<\/b> · resumo de 14\/12/);
    expect(r).toContain("<b>1.</b> <b>87</b> · Prefeitura de Itabela · Itabela/BA");
    expect(r).toContain("<b>2.</b>");
    expect(r).toContain("R$ 45.000,00 · encerra 20/12 09:00");
    expect(r).toContain("valor sigiloso");
    expect(r).toContain("<code>descartar 1</code>");
  });

  it("limita o resumo a 5 editais", () => {
    const sete = Array.from({ length: 7 }, (_, i) => edital({ id: i + 1 }));
    expect(montarResumo(sete, new Date()).match(/<b>\d\.<\/b>/g)).toHaveLength(5);
  });

  it("prazo no singular, e os detalhes trazem um motivo por linha", () => {
    expect(montarPrazo(edital(), 1)).toContain("📅 encerra em 1 dia");
    expect(montarPrazo(edital(), 3)).toContain("encerra em 3 dias");
    expect(montarDetalhes(edital())).toContain("• encaixe alto\n• exclusiva ME/EPP");
  });
});

describe("comandos", () => {
  it("aceita com e sem barra, com o nome do bot e em maiúsculas", () => {
    expect(interpretarComando("descartar 2")).toEqual({ comando: "descartar", n: 2 });
    expect(interpretarComando("/serve 10")).toEqual({ comando: "serve", n: 10 });
    expect(interpretarComando("/detalhes@abby_licit_bot 3")).toEqual({ comando: "detalhes", n: 3 });
    expect(interpretarComando("  AJUDA ")).toEqual({ comando: "ajuda", n: null });
    expect(interpretarComando("/start")).toEqual({ comando: "start", n: null });
  });

  it("conversa solta não é comando", () => {
    expect(interpretarComando("descartar tudo")).toBeNull();
    expect(interpretarComando("bom dia")).toBeNull();
    expect(interpretarComando(undefined)).toBeNull();
  });
});
