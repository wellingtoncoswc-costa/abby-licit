import { createHash } from "node:crypto";
import { z } from "zod";

export interface CnaeEmpresa {
  codigo: string;
  descricao: string;
  tipo: string;
}

export interface EditalParaPrompt {
  orgao: string | null;
  local: string | null;
  modalidade: string;
  /** Texto já formatado, ou nulo quando sigiloso ou ausente. */
  valor: string | null;
  objeto: string;
  informacaoComplementar: string | null;
  itens: string[];
}

/** Itens demais só gastam tokens; os primeiros dizem do que se trata. */
const MAX_ITENS = 30;

/** O código só pode ser um CNAE da empresa: a IA que inventar outro é rejeitada aqui. */
export function esquemaClassificacao(cnaes: CnaeEmpresa[]) {
  const codigos = cnaes.map((c) => c.codigo) as [string, ...string[]];
  return z.object({
    cnaes: z.array(z.object({ codigo: z.enum(codigos), encaixe: z.enum(["alto", "medio", "baixo"]) })),
    tipo: z.enum(["servico", "equipamento", "misto", "nenhum"]),
    lote_misto: z.boolean(),
    motivo: z.string(),
  });
}

export type ResultadoClassificacao = z.infer<ReturnType<typeof esquemaClassificacao>>;

export function montarSistema(cnaes: CnaeEmpresa[]): string {
  const lista = cnaes.map((c) => `- ${c.codigo}: ${c.descricao} (${c.tipo})`).join("\n");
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

export function montarEntrada(e: EditalParaPrompt): string {
  const itens = e.itens.slice(0, MAX_ITENS);
  return [
    `Órgão: ${e.orgao ?? "não informado"}`,
    `Local: ${e.local ?? "não informado"}`,
    `Modalidade: ${e.modalidade}`,
    `Valor estimado: ${e.valor ?? "não informado (pode ser sigiloso)"}`,
    `Objeto: ${e.objeto}`,
    e.informacaoComplementar ? `Informação complementar: ${e.informacaoComplementar}` : "",
    itens.length ? `Itens${e.itens.length > itens.length ? ` (primeiros ${itens.length} de ${e.itens.length})` : ""}:\n${itens.map((i) => `- ${i}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Muda quando muda o que a IA lê (objeto, complemento, itens) ou os CNAEs da empresa. */
export function hashEntrada(e: EditalParaPrompt, cnaes: CnaeEmpresa[]): string {
  const cnaesOrdenados = [...cnaes].sort((a, b) => a.codigo.localeCompare(b.codigo));
  return createHash("sha256")
    .update(JSON.stringify([e.objeto, e.informacaoComplementar, e.itens.slice(0, MAX_ITENS), cnaesOrdenados]))
    .digest("hex");
}
