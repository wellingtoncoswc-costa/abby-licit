import { z } from "zod";

// Tolerantes de propósito: só o que identifica a contratação é obrigatório, o resto pode faltar ou vir
// nulo, e campos desconhecidos passam (`looseObject`) para serem guardados em `edital.bruto`.
const opt = <T extends z.ZodType>(t: T) => t.nullish();

export const orgaoEntidadeSchema = z.looseObject({
  cnpj: z.string(),
  razaoSocial: z.string(),
  esferaId: opt(z.string()),
  poderId: opt(z.string()),
});

export const unidadeOrgaoSchema = z.looseObject({
  ufSigla: opt(z.string()),
  municipioNome: opt(z.string()),
  codigoIbge: opt(z.string()),
  nomeUnidade: opt(z.string()),
});

export const contratacaoSchema = z.looseObject({
  numeroControlePNCP: z.string(),
  anoCompra: opt(z.number()),
  sequencialCompra: opt(z.number()),
  numeroCompra: opt(z.string()),
  processo: opt(z.string()),
  orgaoEntidade: orgaoEntidadeSchema,
  unidadeOrgao: opt(unidadeOrgaoSchema),
  modalidadeId: opt(z.number()),
  modalidadeNome: opt(z.string()),
  objetoCompra: opt(z.string()),
  informacaoComplementar: opt(z.string()),
  valorTotalEstimado: opt(z.number()),
  orcamentoSigilosoCodigo: opt(z.number()),
  orcamentoSigilosoDescricao: opt(z.string()),
  srp: opt(z.boolean()),
  dataPublicacaoPncp: opt(z.string()),
  dataAberturaProposta: opt(z.string()),
  dataEncerramentoProposta: opt(z.string()),
  situacaoCompraNome: opt(z.string()),
  linkSistemaOrigem: opt(z.string()),
});

export const itemSchema = z.looseObject({
  numeroItem: z.number(),
  descricao: opt(z.string()),
  materialOuServico: opt(z.string()),
  quantidade: opt(z.number()),
  unidadeMedida: opt(z.string()),
  valorUnitarioEstimado: opt(z.number()),
  valorTotal: opt(z.number()),
  tipoBeneficio: opt(z.number()),
  tipoBeneficioNome: opt(z.string()),
  catalogoCodigoItem: opt(z.string()),
});

export const arquivoSchema = z.looseObject({
  sequencialDocumento: z.number(),
  titulo: opt(z.string()),
  tipoDocumentoNome: opt(z.string()),
  url: z.string(),
  statusAtivo: opt(z.boolean()),
  dataPublicacaoPncp: opt(z.string()),
});

export const paginaSchema = z.looseObject({
  data: z.array(z.unknown()).default([]),
  totalRegistros: opt(z.number()),
  totalPaginas: opt(z.number()),
});
