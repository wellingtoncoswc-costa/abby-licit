import type { CnaeTermos } from "../cnae/exemplo.js";
import { editalNaRegiao, type Coordenada } from "../regiao.js";
import { normalizar } from "../texto/normalizar.js";

export interface EditalParaFiltro {
  modalidade: number | null;
  objeto: string;
  informacaoComplementar: string | null;
  valorEstimado: string | null;
  sigiloso: boolean;
  dataEncerramento: Date | null;
  /** Nulo enquanto o órgão não foi gravado: esfera e tipo viram critério desconhecido e passam. */
  orgao: { esfera: string | null; tipo: string } | null;
  municipio: Coordenada | null;
}

export interface PerfilFiltro {
  modalidades: number[];
  esferas: string[];
  tiposOrgao: string[];
  valorMin: string | null;
  valorMax: string | null;
  base: Coordenada;
  raioKm: number;
  /** A empresa atende fora da região: serviço presencial deixa de exigir o raio. */
  atendeFora: boolean;
  cnaes: CnaeTermos[];
}

export interface ResultadoFiltro {
  passou: boolean;
  cnaes: string[];
  /** Sempre preenchido quando `passou` é falso. */
  motivo: string | null;
}

const PALAVRAS_COMPRA = ["aquisicao", "compra", "fornecimento", "registro de precos"];
const PALAVRAS_SERVICO = ["manutencao", "servico", "locacao", "conserto", "reparo", "recarga", "instalacao", "implantacao", "prestacao", "assistencia tecnica"];

/** Objetos que não dizem o que se compra; o filtro olha os itens. */
const PADROES_GENERICOS = [
  /^aquisicao de materia(l|is)( permanente| de consumo)?$/,
  /material permanente/,
  /materia(l|is) de consumo/,
  /materia(l|is) diversos/,
  /aquisicao de bens/,
  /aquisicao de equipamentos e materia(l|is) permanente/,
  /^aquisicao de equipamentos( diversos)?$/,
  /^prestacao de servicos$/,
  /^contratacao de empresa$/,
];

export function objetoGenerico(objeto: string): boolean {
  const n = normalizar(objeto);
  return PADROES_GENERICOS.some((re) => re.test(n));
}

/** O termo casa como palavra ou expressão inteira, não como pedaço de palavra (aceita plural simples). */
export function contemTermo(textoNorm: string, termo: string): boolean {
  const t = normalizar(termo);
  if (!t) return false;
  return new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?($|[^a-z0-9])`).test(textoNorm);
}

const descarte = (motivo: string): ResultadoFiltro => ({ passou: false, cnaes: [], motivo });

/**
 * Primeiro filtro, sem IA. As regras rodam nesta ordem e o primeiro descarte vira o motivo.
 * `itens` só entra no texto quando o objeto é genérico.
 */
export function filtrar(
  e: EditalParaFiltro,
  itens: { descricao: string }[] | undefined,
  perfil: PerfilFiltro,
  agora = new Date(),
): ResultadoFiltro {
  if (e.modalidade === null || !perfil.modalidades.includes(e.modalidade)) return descarte(`modalidade ${e.modalidade ?? "desconhecida"} desativada`);
  if (e.orgao?.esfera && !perfil.esferas.includes(e.orgao.esfera)) return descarte(`esfera ${e.orgao.esfera} desativada`);
  if (e.orgao && !perfil.tiposOrgao.includes(e.orgao.tipo)) return descarte(`tipo de órgão ${e.orgao.tipo} desativado`);
  if (e.dataEncerramento && e.dataEncerramento <= agora) return descarte("prazo encerrado");
  if (!e.sigiloso && e.valorEstimado !== null) {
    const v = Number(e.valorEstimado);
    if (perfil.valorMin !== null && v < Number(perfil.valorMin)) return descarte(`valor ${e.valorEstimado} abaixo do mínimo`);
    if (perfil.valorMax !== null && v > Number(perfil.valorMax)) return descarte(`valor ${e.valorEstimado} acima do máximo`);
  }

  const generico = objetoGenerico(e.objeto);
  const texto = normalizar(
    [e.objeto, e.informacaoComplementar, ...(generico ? (itens ?? []).map((i) => i.descricao) : [])].filter(Boolean).join(" "),
  );
  const ehCompra = PALAVRAS_COMPRA.some((t) => contemTermo(texto, t));
  const ehServico = PALAVRAS_SERVICO.some((t) => contemTermo(texto, t));
  const regiao = editalNaRegiao({ municipio: e.municipio }, { base: perfil.base, raioKm: perfil.raioKm });

  const cnaes: string[] = [];
  let foraDaRegiao = false;
  let excluido = false;
  let pareceServico = false;
  for (const c of perfil.cnaes) {
    if (c.excluir.some((t) => contemTermo(texto, t))) {
      excluido = true;
      continue;
    }
    if (c.exigeCompra && ehServico && !ehCompra) {
      pareceServico = true;
      continue;
    }
    if (!c.incluir.some((t) => contemTermo(texto, t))) continue;
    if (c.tipo === "servico_presencial" && !perfil.atendeFora && !regiao.naRegiao) {
      foraDaRegiao = true;
      continue;
    }
    cnaes.push(c.codigo);
  }
  if (cnaes.length) return { passou: true, cnaes, motivo: null };
  if (foraDaRegiao) return descarte(`serviço presencial fora da região: ${regiao.motivo}`);
  if (excluido) return descarte("termo de exclusão do CNAE");
  if (pareceServico) return descarte("serviço sobre equipamento, não é compra");
  return descarte(generico && !itens?.length ? "objeto genérico e sem itens" : "nenhum termo de CNAE no objeto");
}
