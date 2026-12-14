import { z } from "zod";
import type { CnaeEmpresa } from "./classificacao.js";
import type { PaginaPdf } from "../../pdf/extrair.js";

/** Toda informação cita o arquivo e a página de onde veio (regra do projeto). */
const ref = { arquivo: z.number().int().min(1), pagina: z.number().int().min(1) };
const texto = z.object({ valor: z.string(), ...ref });
/** Nulo quando o edital não diz. */
const campo = texto.nullable();

export const esquemaFicha = z.object({
  objeto: campo,
  itens_interesse: z.array(texto),
  datas: z.object({ abertura: campo, encerramento: campo, sessao: campo, impugnacao: campo, esclarecimentos: campo }),
  portal: campo,
  criterio_julgamento: campo,
  regime: campo,
  exigencias: z.object({
    atestados: z.array(texto),
    visita_tecnica: z.object({ valor: z.string(), obrigatoria: z.boolean(), ...ref }).nullable(),
    amostra: campo,
  }),
  riscos: z.array(texto),
});

export type FichaResumida = z.infer<typeof esquemaFicha>;

export function montarSistemaFicha(cnaes: CnaeEmpresa[]): string {
  return [
    "Você resume editais de licitação e dispensa brasileiros para uma microempresa de informática.",
    "O texto vem dividido em arquivos (=== ARQUIVO n ===) e páginas ([página N]).",
    "",
    "CNAEs da empresa:",
    cnaes.map((c) => `- ${c.codigo}: ${c.descricao} (${c.tipo})`).join("\n"),
    "",
    "Regras:",
    "- Preencha cada campo só com o que o texto diz. Se não achar, devolva null (ou lista vazia). Nunca invente.",
    "- Todo valor leva o número do arquivo e da página de onde saiu.",
    "- itens_interesse: itens ou lotes que a empresa poderia fornecer, pelos CNAEs acima.",
    "- datas: escreva como está no edital, com hora quando houver.",
    "- exigencias.visita_tecnica.obrigatoria é verdadeiro só se o edital torna a visita obrigatória (não facultativa).",
    "- riscos: cláusulas que pesam contra uma microempresa (garantia alta, prazo de entrega curto, multa pesada, exigência de atestado difícil).",
    "- Seja breve: cada valor tem no máximo duas frases.",
  ].join("\n");
}

export interface ArquivoParaFicha {
  titulo: string;
  paginas: PaginaPdf[];
}

const PREAMBULO = 3;
const SECOES = /\b(objeto|habilita[cç][aã]o|prazo|abertura|encerramento|impugna|esclarecimento|visita t[eé]cnica|atestado|amostra|crit[eé]rio de julgamento|garantia|multa|sess[aã]o p[uú]blica)/gi;

/**
 * Corta o que passa de `maxChars` ficando com as páginas mais úteis: as primeiras (preâmbulo) e as que mais
 * citam objeto, habilitação e prazos. Devolve `parcial` quando algo ficou de fora.
 */
export function selecionarPaginas(arquivos: ArquivoParaFicha[], maxChars: number) {
  const todas = arquivos.flatMap((a, ai) => a.paginas.map((p) => ({ ai, p, pontos: p.numero <= PREAMBULO ? 1000 - p.numero : (p.texto.match(SECOES)?.length ?? 0) })));
  const total = todas.reduce((s, x) => s + x.p.texto.length, 0);
  if (total <= maxChars) return { arquivos, parcial: false };
  const escolhidas = new Set<(typeof todas)[number]>();
  let usado = 0;
  for (const x of [...todas].sort((a, b) => b.pontos - a.pontos)) {
    if (usado + x.p.texto.length > maxChars) continue;
    escolhidas.add(x);
    usado += x.p.texto.length;
  }
  return {
    arquivos: arquivos.map((a, ai) => ({ ...a, paginas: todas.filter((x) => x.ai === ai && escolhidas.has(x)).map((x) => x.p) })),
    parcial: true,
  };
}

export function montarEntradaFicha(e: { orgao: string | null; objeto: string }, arquivos: ArquivoParaFicha[]): string {
  const corpo = arquivos.map(
    (a, i) => `=== ARQUIVO ${i + 1}: ${a.titulo} ===\n${a.paginas.map((p) => `[página ${p.numero}]\n${p.texto}`).join("\n\n")}`,
  );
  return [`Órgão: ${e.orgao ?? "não informado"}`, `Objeto (resumo do portal): ${e.objeto}`, "", ...corpo].join("\n");
}
