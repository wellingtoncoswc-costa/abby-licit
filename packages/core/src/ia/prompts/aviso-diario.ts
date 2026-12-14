import { z } from "zod";

export const MODALIDADE_DIARIO: Record<string, number> = { concorrencia: 4, pregao: 6, dispensa: 8, credenciamento: 12 };

export const esquemaAviso = z.object({
  nao_e_licitacao: z.boolean(),
  orgao: z.string().nullable(),
  modalidade: z.enum(["concorrencia", "pregao", "dispensa", "credenciamento", "outra"]).nullable(),
  numero_processo: z.string().nullable(),
  objeto: z.string().nullable(),
  /** Como está no ato, por exemplo "R$ 45.000,00". */
  valor: z.string().nullable(),
  /** Data e hora da abertura em ISO 8601 com fuso, por exemplo 2026-12-20T09:00:00-03:00. */
  data_abertura: z.string().nullable(),
  onde_obter_edital: z.string().nullable(),
});

export type AvisoDiario = z.infer<typeof esquemaAviso>;

export const SISTEMA_AVISO = [
  "Você lê um trecho de diário oficial municipal brasileiro e extrai os dados de um aviso de licitação, dispensa ou chamamento.",
  "Regras:",
  "- Se o trecho não for um aviso de licitação, dispensa ou chamamento (por exemplo contrato, portaria, extrato, retificação), devolva nao_e_licitacao verdadeiro e os demais campos nulos.",
  "- Preencha só o que o texto diz. Se não achar, devolva null. Nunca invente.",
  "- objeto: o que será contratado, em uma ou duas frases.",
  "- data_abertura: a abertura das propostas ou da sessão, em ISO 8601 com fuso -03:00 quando o texto não disser outro.",
  "- onde_obter_edital: endereço, site ou portal onde o edital está disponível.",
].join("\n");

/** Atos enormes só gastam tokens; o aviso cabe nos primeiros caracteres. */
const MAX_CHARS_ATO = 12_000;

export const montarEntradaAviso = (ato: string, cidade: string | null) =>
  `Município do diário: ${cidade ?? "não informado"}\n\n${ato.slice(0, MAX_CHARS_ATO)}`;
