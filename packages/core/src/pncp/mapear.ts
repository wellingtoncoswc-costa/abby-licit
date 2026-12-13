import { createHash } from "node:crypto";
import type { Contratacao, ItemPncp } from "./tipos.js";

/** O formato de `upsertEdital` (packages/db): as colunas de `edital` que a coleta preenche. */
export interface EditalNovo {
  fonte: "pncp";
  chaveFonte: string;
  numeroProcesso: string | null;
  modalidade: number | null;
  objeto: string;
  informacaoComplementar: string | null;
  valorEstimado: string | null;
  sigiloso: boolean;
  srp: boolean;
  dataPublicacao: Date | null;
  dataAbertura: Date | null;
  dataEncerramento: Date | null;
  situacao: string | null;
  linkPortal: string | null;
  municipioIbge: number | null;
  uf: string | null;
  hashConteudo: string;
  bruto: Contratacao;
}

export interface OrgaoNovo {
  cnpj: string;
  razaoSocial: string;
  esfera: "F" | "E" | "M" | "D" | null;
  poder: string | null;
}

export interface ItemNovo {
  numero: number;
  materialServico: "M" | "S" | null;
  descricao: string;
  quantidade: string | null;
  unidade: string | null;
  valorUnitarioEstimado: string | null;
  catalogoCodigo: string | null;
  beneficioMeEpp: "exclusiva" | "subcontratacao" | "cota_reservada" | null;
}

/**
 * A API manda horas sem fuso (`2026-12-12T00:10:14`); são horas de Brasília (UTC-3, sem horário de
 * verão desde 2019). Guardamos em UTC.
 */
export function parseDataPncp(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const centavos = (n: number | null | undefined) => (n == null ? null : n.toFixed(2));
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Valor zero ou ausente, ou orçamento marcado como sigiloso: o critério de valor fica desconhecido. */
function ehSigiloso(c: Contratacao): boolean {
  const sig = semAcento(c.orcamentoSigilosoDescricao ?? "");
  return !c.valorTotalEstimado || (sig !== "" && sig !== "compra sem sigilo");
}

/** Hash dos campos que importam, em ordem fixa: muda só quando o conteúdo muda, não a ordem do JSON. */
function hashConteudo(e: Omit<EditalNovo, "hashConteudo" | "bruto">): string {
  const campos = [
    e.objeto,
    e.informacaoComplementar,
    e.valorEstimado,
    e.sigiloso,
    e.dataAbertura?.toISOString() ?? null,
    e.dataEncerramento?.toISOString() ?? null,
    e.situacao,
    e.linkPortal,
  ];
  return createHash("sha256").update(JSON.stringify(campos)).digest("hex");
}

export function contratacaoParaEdital(c: Contratacao): { edital: EditalNovo; orgao: OrgaoNovo } {
  const ibge = Number(c.unidadeOrgao?.codigoIbge);
  const base = {
    fonte: "pncp" as const,
    chaveFonte: c.numeroControlePNCP,
    numeroProcesso: c.processo ?? c.numeroCompra ?? null,
    modalidade: c.modalidadeId ?? null,
    objeto: c.objetoCompra ?? "",
    informacaoComplementar: c.informacaoComplementar ?? null,
    valorEstimado: centavos(c.valorTotalEstimado),
    sigiloso: ehSigiloso(c),
    srp: c.srp ?? false,
    dataPublicacao: parseDataPncp(c.dataPublicacaoPncp),
    dataAbertura: parseDataPncp(c.dataAberturaProposta),
    dataEncerramento: parseDataPncp(c.dataEncerramentoProposta),
    situacao: c.situacaoCompraNome ?? null,
    linkPortal: c.linkSistemaOrigem ?? null,
    municipioIbge: Number.isInteger(ibge) && ibge > 0 ? ibge : null,
    uf: c.unidadeOrgao?.ufSigla ?? null,
  };
  const esfera = c.orgaoEntidade.esferaId;
  return {
    edital: { ...base, hashConteudo: hashConteudo(base), bruto: c },
    orgao: {
      cnpj: c.orgaoEntidade.cnpj,
      razaoSocial: c.orgaoEntidade.razaoSocial,
      esfera: esfera === "F" || esfera === "E" || esfera === "M" || esfera === "D" ? esfera : null,
      poder: c.orgaoEntidade.poderId ?? null,
    },
  };
}

// Tabela "tipo de benefício" do manual do PNCP: 1 exclusiva ME/EPP, 2 subcontratação, 3 cota reservada,
// 4 sem benefício, 5 não se aplica.
const BENEFICIO = { 1: "exclusiva", 2: "subcontratacao", 3: "cota_reservada" } as const;

export function itemParaItemNovo(i: ItemPncp): ItemNovo {
  const ms = i.materialOuServico;
  return {
    numero: i.numeroItem,
    materialServico: ms === "M" || ms === "S" ? ms : null,
    descricao: i.descricao ?? "",
    quantidade: i.quantidade == null ? null : String(i.quantidade),
    unidade: i.unidadeMedida ?? null,
    valorUnitarioEstimado: centavos(i.valorUnitarioEstimado),
    catalogoCodigo: i.catalogoCodigoItem ?? null,
    beneficioMeEpp: BENEFICIO[i.tipoBeneficio as keyof typeof BENEFICIO] ?? null,
  };
}
