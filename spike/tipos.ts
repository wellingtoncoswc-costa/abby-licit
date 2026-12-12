/**
 * Tipos da API de consultas do PNCP usados no spike.
 *
 * Só os campos que o spike lê estão tipados; a API devolve mais. Os nomes seguem o
 * manual da API de consultas, versão 1.0. Campos marcados como opcionais podem vir
 * ausentes ou nulos em contratações reais.
 */

export interface OrgaoEntidade {
  cnpj: string;
  razaoSocial: string;
  /** "F" federal, "E" estadual, "M" municipal, "D" distrital. */
  esferaId?: string | null;
  /** "E" executivo, "L" legislativo, "J" judiciário. */
  poderId?: string | null;
}

export interface UnidadeOrgao {
  ufSigla?: string | null;
  municipioNome?: string | null;
  codigoIbge?: string | null;
  nomeUnidade?: string | null;
}

export interface Contratacao {
  numeroControlePNCP: string;
  anoCompra: number;
  sequencialCompra: number;
  orgaoEntidade: OrgaoEntidade;
  unidadeOrgao?: UnidadeOrgao | null;
  modalidadeId: number;
  modalidadeNome?: string | null;
  objetoCompra: string;
  informacaoComplementar?: string | null;
  valorTotalEstimado?: number | null;
  orcamentoSigilosoCodigo?: number | null;
  orcamentoSigilosoDescricao?: string | null;
  srp?: boolean | null;
  dataPublicacaoPncp: string;
  dataAberturaProposta?: string | null;
  dataEncerramentoProposta?: string | null;
  situacaoCompraNome?: string | null;
  linkSistemaOrigem?: string | null;
}

/** Envelope paginado das consultas de contratações. */
export interface PaginaPncp<T> {
  data: T[];
  totalRegistros: number;
  totalPaginas: number;
  numeroPagina: number;
  paginasRestantes: number;
  empty: boolean;
}

/** Modalidades de interesse definidas no plano. */
export const MODALIDADES: Record<number, string> = {
  4: "Concorrência eletrônica",
  6: "Pregão eletrônico",
  8: "Dispensa",
  12: "Credenciamento",
};

export const ESFERAS: Record<string, string> = {
  F: "Federal",
  E: "Estadual",
  M: "Municipal",
  D: "Distrital",
};
