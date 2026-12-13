/**
 * Classificação pela IA: recebe uma contratação que passou no filtro por termos e diz
 * quais CNAEs combinam, o grau de encaixe e uma frase de motivo.
 *
 * No spike isto serve para medir tokens e custo. As chamadas reais só acontecem com
 * --classificar e com credencial da API do Claude configurada (ANTHROPIC_API_KEY ou
 * `ant auth login`); sem isso o spike estima os tokens.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { CNAES_EXEMPLO, type CnaeTermos } from "./termos.js";
import { estimarTokens, type MedidaTokens } from "./custo.js";
import { nomeModalidade } from "./analise.js";
import type { Contratacao } from "./tipos.js";

export function esquemaClassificacao(cnaes: CnaeTermos[] = CNAES_EXEMPLO) {
  const codigos = cnaes.map((c) => c.codigo) as [string, ...string[]];
  return z.object({
    cnaes: z.array(z.object({ codigo: z.enum(codigos), encaixe: z.enum(["alto", "medio", "baixo"]) })),
    tipo: z.enum(["servico", "equipamento", "misto", "nenhum"]),
    lote_misto: z.boolean(),
    motivo: z.string(),
  });
}

export type Classificacao = z.infer<ReturnType<typeof esquemaClassificacao>>;

export function montarSistema(cnaes: CnaeTermos[] = CNAES_EXEMPLO): string {
  const lista = cnaes.map((c) => `- ${c.codigo}: ${c.descricao}`).join("\n");
  return [
    "Você faz a triagem de licitações e dispensas públicas brasileiras para uma microempresa de informática.",
    "Diga quais CNAEs da empresa combinam com o objeto da contratação.",
    "",
    "CNAEs da empresa:",
    lista,
    "",
    "Regras:",
    "- encaixe alto: a empresa poderia executar ou fornecer o objeto principal.",
    "- encaixe medio: só parte do objeto combina, ou o objeto é vago mas provavelmente inclui algo da empresa.",
    "- encaixe baixo: a ligação é fraca ou incerta.",
    "- Se nenhum CNAE combina, devolva a lista vazia e tipo nenhum.",
    "- lote_misto é verdadeiro quando o objeto junta informática com itens de outra área (por exemplo, móveis).",
    "- motivo: uma frase curta em português explicando a decisão.",
  ].join("\n");
}

export function montarEntrada(c: Contratacao): string {
  const valor = c.valorTotalEstimado ? `R$ ${c.valorTotalEstimado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "não informado (pode ser sigiloso)";
  const local = [c.unidadeOrgao?.municipioNome, c.unidadeOrgao?.ufSigla].filter(Boolean).join("/") || "não informado";
  return [
    `Órgão: ${c.orgaoEntidade?.razaoSocial ?? "não informado"}`,
    `Local: ${local}`,
    `Modalidade: ${nomeModalidade(c.modalidadeId ?? 0)}`,
    `Valor estimado: ${valor}`,
    `Objeto: ${c.objetoCompra}`,
    c.informacaoComplementar ? `Informação complementar: ${c.informacaoComplementar}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Tokens que a saída estruturada acrescenta ao pedido (instruções do formato JSON).
 * Valor estimado; a contagem real substitui isto quando há credencial.
 */
const SOBRECARGA_FORMATO = 200;
/** JSON de resposta típico: dois CNAEs, tipo, lote misto e uma frase de motivo. */
const SAIDA_ESTIMADA = 120;

/** Estimativa sem chamar a API. */
export function estimarTokensAmostra(amostra: Contratacao[], cnaes: CnaeTermos[] = CNAES_EXEMPLO): MedidaTokens {
  const sistema = estimarTokens(montarSistema(cnaes));
  const soma = amostra.reduce((s, c) => s + estimarTokens(montarEntrada(c)), 0);
  const media = amostra.length ? soma / amostra.length : 0;
  return { entrada: Math.round(sistema + SOBRECARGA_FORMATO + media), saida: SAIDA_ESTIMADA, origem: "estimados", amostra: amostra.length };
}

export const EFFORT_TRIAGEM = "low" as const;

/** Conta os tokens de entrada exatos pelo endpoint de contagem (gratuito, pede credencial). */
export async function contarTokensAmostra(client: Anthropic, modelo: string, amostra: Contratacao[], cnaes: CnaeTermos[] = CNAES_EXEMPLO): Promise<MedidaTokens> {
  const formato = zodOutputFormat(esquemaClassificacao(cnaes));
  let soma = 0;
  for (const c of amostra) {
    const r = await client.messages.countTokens({
      model: modelo,
      system: montarSistema(cnaes),
      messages: [{ role: "user", content: montarEntrada(c) }],
      output_config: { format: formato, effort: EFFORT_TRIAGEM },
    });
    soma += r.input_tokens;
  }
  return { entrada: Math.round(soma / Math.max(amostra.length, 1)), saida: SAIDA_ESTIMADA, origem: "contados", amostra: amostra.length };
}

export interface ResultadoClassificacao {
  numeroControlePNCP: string;
  objeto: string;
  modelo: string;
  classificacao: Classificacao | null;
  recusado: boolean;
  entrada: number;
  saida: number;
  erro?: string;
}

/** Classifica com o modelo menor (Claude Haiku 5.5). */
export async function classificarMenor(client: Anthropic, modelo: string, c: Contratacao, cnaes: CnaeTermos[] = CNAES_EXEMPLO): Promise<ResultadoClassificacao> {
  const base = { numeroControlePNCP: c.numeroControlePNCP, objeto: c.objetoCompra ?? "", modelo };
  try {
    const r = await client.messages.parse({
      model: modelo,
      max_tokens: 2048,
      system: montarSistema(cnaes),
      messages: [{ role: "user", content: montarEntrada(c) }],
      output_config: { format: zodOutputFormat(esquemaClassificacao(cnaes)), effort: EFFORT_TRIAGEM },
    });
    const recusado = r.stop_reason === "refusal";
    return { ...base, classificacao: recusado ? null : r.parsed_output, recusado, entrada: r.usage.input_tokens, saida: r.usage.output_tokens };
  } catch (e) {
    return { ...base, classificacao: null, recusado: false, entrada: 0, saida: 0, erro: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Classifica com o modelo maior (Claude Opus 5.5), para comparar a qualidade.
 * Usa o fallback do servidor: se o modelo recusar o pedido, a API refaz com outro
 * modelo na mesma chamada.
 */
export async function classificarMaior(client: Anthropic, modelo: string, c: Contratacao, cnaes: CnaeTermos[] = CNAES_EXEMPLO): Promise<ResultadoClassificacao> {
  const base = { numeroControlePNCP: c.numeroControlePNCP, objeto: c.objetoCompra ?? "", modelo };
  try {
    const r = await client.beta.messages.parse({
      model: modelo,
      max_tokens: 4096,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: montarSistema(cnaes),
      messages: [{ role: "user", content: montarEntrada(c) }],
      output_config: { format: betaZodOutputFormat(esquemaClassificacao(cnaes)), effort: EFFORT_TRIAGEM },
    });
    const recusado = r.stop_reason === "refusal";
    return { ...base, classificacao: recusado ? null : r.parsed_output, recusado, entrada: r.usage.input_tokens, saida: r.usage.output_tokens };
  } catch (e) {
    return { ...base, classificacao: null, recusado: false, entrada: 0, saida: 0, erro: e instanceof Error ? e.message : String(e) };
  }
}

/** Média de tokens das chamadas que deram certo. */
export function medirTokens(resultados: ResultadoClassificacao[]): MedidaTokens | null {
  const ok = resultados.filter((r) => !r.erro && r.entrada > 0);
  if (!ok.length) return null;
  return {
    entrada: Math.round(ok.reduce((s, r) => s + r.entrada, 0) / ok.length),
    saida: Math.round(ok.reduce((s, r) => s + r.saida, 0) / ok.length),
    origem: "medidos",
    amostra: ok.length,
  };
}

/** Quantos editais os dois modelos classificaram igual (mesmo conjunto de CNAEs com encaixe alto ou médio). */
export function concordancia(menor: ResultadoClassificacao[], maior: ResultadoClassificacao[]) {
  const chave = (r: ResultadoClassificacao) =>
    (r.classificacao?.cnaes ?? [])
      .filter((x) => x.encaixe !== "baixo")
      .map((x) => x.codigo)
      .sort()
      .join(",");
  const porId = new Map(menor.map((r) => [r.numeroControlePNCP, r]));
  let comparados = 0;
  let iguais = 0;
  const diferentes: { objeto: string; menor: string; maior: string }[] = [];
  for (const g of maior) {
    const m = porId.get(g.numeroControlePNCP);
    if (!m || !m.classificacao || !g.classificacao) continue;
    comparados++;
    if (chave(m) === chave(g)) iguais++;
    else diferentes.push({ objeto: g.objeto, menor: chave(m) || "nenhum", maior: chave(g) || "nenhum" });
  }
  return { comparados, iguais, diferentes };
}
