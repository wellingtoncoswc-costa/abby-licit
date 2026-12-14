import { normalizar } from "../texto/normalizar.js";
import type { PaginaPdf } from "../pdf/extrair.js";

export interface Ato {
  titulo: string;
  texto: string;
  paginaInicial: number;
  paginaFinal: number;
  /** Aviso de licitação, dispensa ou chamamento: só estes vão para a IA. */
  licitacao: boolean;
}

const LICITACAO =
  /^(aviso de (licitacao|dispensa|chamamento|credenciamento|abertura)|(aviso de )?pregao (eletronico|presencial)|concorrencia|dispensa( eletronica| de licitacao)?|chamamento|credenciamento|edital de (licitacao|pregao|chamamento))\b/;
/** Atos que não são aviso, mas encerram o anterior; retificação e adiamento ficam para a T30. */
const OUTROS =
  /^(extrato|retificacao|aviso de retificacao|adiamento|aviso de adiamento|errata|portaria|decreto|lei |resolucao|ata |homologacao|resultado|contrato|termo (aditivo|de)|ordem de servico|edital de (concurso|convocacao))\b/;
const MAX_TITULO = 120;
/** Um título logo depois de outro ("AVISO DE LICITAÇÃO" e "PREGÃO ELETRÔNICO Nº 5") é o mesmo ato. */
const LINHAS_DO_CABECALHO = 3;

/** Corta o texto das páginas em atos pelos títulos comuns, guardando a página inicial e a final de cada um. */
export function recortarAtos(paginas: PaginaPdf[]): Ato[] {
  const atos: (Ato & { linhas: string[] })[] = [];
  for (const p of paginas) {
    for (const linha of p.texto.split("\n")) {
      const t = linha.trim();
      if (!t) continue;
      const n = normalizar(t);
      const ehLicitacao = t.length <= MAX_TITULO && LICITACAO.test(n);
      const ehOutro = t.length <= MAX_TITULO && !ehLicitacao && OUTROS.test(n);
      const atual = atos.at(-1);
      if ((ehLicitacao || ehOutro) && !(ehLicitacao && atual?.licitacao && atual.linhas.length < LINHAS_DO_CABECALHO)) {
        atos.push({ titulo: t, texto: "", paginaInicial: p.numero, paginaFinal: p.numero, licitacao: ehLicitacao, linhas: [t] });
        continue;
      }
      if (!atual) continue; // texto antes do primeiro título (cabeçalho do diário)
      atual.linhas.push(t);
      atual.paginaFinal = p.numero;
    }
  }
  return atos.map(({ linhas, ...a }) => ({ ...a, texto: linhas.join("\n") }));
}
