import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import type { ArmazemIa, RegistroChamada } from "./armazem.js";
import { avisarTeto, ErroTetoIa, podeGastar } from "./orcamento.js";
import { calcularCusto, type UsoTokens } from "./precos.js";
import type { RespostaIa, SdkIa } from "./sdk.js";

export interface DepsIa {
  sdk: SdkIa;
  armazem: ArmazemIa;
  /** Dia civil de hoje no fuso do sistema (AAAA-MM-DD), para o alerta de teto não repetir. */
  hoje?: () => string;
}

export interface PedidoIa<T> {
  finalidade: RegistroChamada["finalidade"];
  modelo: string;
  sistema: string;
  entrada: string;
  schema: z.ZodType<T>;
  empresaId: number;
  maxTokens?: number;
  /** USD que esta chamada deve custar, para recusar antes de passar do teto. */
  estimativaUsd?: number;
}

export class ErroIa extends Error {
  constructor(mensagem: string, public chamadaId?: number) {
    super(mensagem);
    this.name = "ErroIa";
  }
}

export const usoDe = (r: RespostaIa): UsoTokens => ({
  entrada: r.usage.input_tokens,
  saida: r.usage.output_tokens,
  cacheLido: r.usage.cache_read_input_tokens ?? 0,
  cacheCriado: r.usage.cache_creation_input_tokens ?? 0,
});

/** Parâmetros de uma mensagem com saída estruturada; o bloco de sistema vai com cache. */
export function montarParams<T>(p: Pick<PedidoIa<T>, "modelo" | "sistema" | "entrada" | "schema" | "maxTokens">) {
  return {
    model: p.modelo,
    max_tokens: p.maxTokens ?? 2048,
    system: [{ type: "text", text: p.sistema, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: p.entrada }],
    output_config: { format: zodOutputFormat(p.schema) },
  };
}

/** Lê o JSON da resposta e valida com o schema; falha com `ErroIa` se recusou, cortou ou veio fora do formato. */
export function lerResposta<T>(r: RespostaIa, schema: z.ZodType<T>): T {
  if (r.stop_reason === "refusal") throw new ErroIa("O modelo recusou o pedido.");
  if (r.stop_reason === "max_tokens") throw new ErroIa("Resposta cortada por limite de tokens.");
  const texto = r.content.find((b) => b.type === "text")?.text ?? "";
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new ErroIa("Resposta da IA não é JSON válido.");
  }
  const v = schema.safeParse(json);
  if (!v.success) throw new ErroIa(`Resposta da IA fora do formato: ${v.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  return v.data;
}

export const diaDe = (d: Date, fuso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: fuso }).format(d);

export const hojeDe = (d: DepsIa) => (d.hoje ?? (() => diaDe(new Date(), "America/Bahia")))();

/** Única porta de chamada à API do Claude: confere o teto, chama, valida e grava `chamada_ia` com custo. */
export async function chamar<T>(deps: DepsIa, p: PedidoIa<T>): Promise<T> {
  const { sdk, armazem } = deps;
  const orcamento = await podeGastar(armazem, p.empresaId, p.estimativaUsd);
  if (!orcamento.pode) throw new ErroTetoIa(orcamento.gasto, orcamento.teto);

  const inicio = Date.now();
  const base = { empresaId: p.empresaId, finalidade: p.finalidade, modelo: p.modelo };
  let resposta: RespostaIa;
  try {
    resposta = await sdk.messages.create(montarParams(p));
  } catch (e) {
    const id = await armazem.registrar({
      ...base,
      uso: { entrada: 0, saida: 0, cacheLido: 0, cacheCriado: 0 },
      custoUsd: "0.000000",
      duracaoMs: Date.now() - inicio,
      sucesso: false,
      erro: e instanceof Error ? e.message : String(e),
    });
    throw new ErroIa(`Falha na chamada à IA: ${e instanceof Error ? e.message : String(e)}`, id);
  }

  let resultado: T | undefined;
  let erro: ErroIa | undefined;
  try {
    resultado = lerResposta(resposta, p.schema);
  } catch (e) {
    erro = e instanceof ErroIa ? e : new ErroIa(String(e));
  }
  // A chamada foi cobrada mesmo quando a resposta não presta.
  const uso = usoDe(resposta);
  const id = await armazem.registrar({
    ...base,
    uso,
    custoUsd: calcularCusto(p.modelo, uso),
    duracaoMs: Date.now() - inicio,
    sucesso: !erro,
    erro: erro?.message,
  });
  await avisarTeto(armazem, p.empresaId, hojeDe(deps));
  if (erro) {
    erro.chamadaId = id;
    throw erro;
  }
  return resultado as T;
}
