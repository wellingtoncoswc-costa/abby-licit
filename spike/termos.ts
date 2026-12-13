/**
 * Filtro por termos do spike: os 5 CNAEs de exemplo do escopo, cada um com termos de
 * incluir e de excluir. As listas são um primeiro rascunho para medir volume; as
 * definitivas saem dos CNAEs confirmados com o contador (etapa 4 do plano).
 */
import { CNAES_EXEMPLO, type CnaeTermos, type TipoCnae } from "@abby-licit/core";
import type { Contratacao } from "./tipos.js";

export { CNAES_EXEMPLO, type CnaeTermos, type TipoCnae };

const PALAVRAS_COMPRA = ["aquisicao", "compra", "fornecimento", "registro de precos"];
const PALAVRAS_SERVICO = ["manutencao", "servico", "locacao", "conserto", "reparo", "recarga", "instalacao", "implantacao", "prestacao", "assistencia tecnica"];


/** Minúsculas, sem acento, espaços normalizados. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\-/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** O termo casa como palavra ou expressão inteira, não como pedaço de palavra. */
function contemTermo(textoNorm: string, termo: string): boolean {
  const t = normalizar(termo);
  if (!t) return false;
  // Aceita plural simples no fim do termo ("impressora" casa "impressoras").
  const re = new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?($|[^a-z0-9])`);
  return re.test(textoNorm);
}

export interface ResultadoFiltro {
  cnaes: string[];
  tipos: TipoCnae[];
  termos: string[];
}

/** Aplica os termos de cada CNAE ao objeto (e à informação complementar). */
export function filtrarPorTermos(c: Pick<Contratacao, "objetoCompra" | "informacaoComplementar">, cnaes: CnaeTermos[] = CNAES_EXEMPLO): ResultadoFiltro {
  const texto = normalizar(`${c.objetoCompra ?? ""} ${c.informacaoComplementar ?? ""}`);
  const res: ResultadoFiltro = { cnaes: [], tipos: [], termos: [] };
  const ehCompra = PALAVRAS_COMPRA.some((t) => contemTermo(texto, t));
  const ehServico = PALAVRAS_SERVICO.some((t) => contemTermo(texto, t));
  for (const cnae of cnaes) {
    if (cnae.excluir.some((t) => contemTermo(texto, t))) continue;
    if (cnae.exigeCompra && ehServico && !ehCompra) continue;
    const achados = cnae.incluir.filter((t) => contemTermo(texto, t));
    if (achados.length) {
      res.cnaes.push(cnae.codigo);
      if (!res.tipos.includes(cnae.tipo)) res.tipos.push(cnae.tipo);
      res.termos.push(...achados);
    }
  }
  return res;
}

/**
 * Região de Itabela (BA) usada no spike para serviços presenciais. É uma lista
 * provisória de municípios vizinhos; a definitiva sai do raio em km que o Wellington
 * definir, calculado pela tabela de coordenadas do IBGE (etapa 3 do plano).
 */
export const REGIAO_ITABELA = {
  uf: "BA",
  municipios: [
    "Itabela",
    "Eunápolis",
    "Porto Seguro",
    "Santa Cruz Cabrália",
    "Belmonte",
    "Itagimirim",
    "Guaratinga",
    "Itapebi",
    "Itamaraju",
    "Jucuruçu",
    "Prado",
    "Canavieiras",
    "Mascote",
    "Potiraguá",
    "Itarantim",
    "Camacan",
    "Teixeira de Freitas",
  ],
};

export function naRegiao(c: Pick<Contratacao, "unidadeOrgao">, regiao = REGIAO_ITABELA): boolean {
  const uf = c.unidadeOrgao?.ufSigla ?? "";
  const mun = normalizar(c.unidadeOrgao?.municipioNome ?? "");
  if (uf !== regiao.uf) return false;
  return regiao.municipios.some((m) => normalizar(m) === mun);
}

/**
 * Um edital passa no filtro do spike se casar com algum CNAE de equipamento ou
 * serviço remoto (Brasil todo), ou com algum CNAE de serviço presencial e estiver na
 * região de Itabela.
 */
export function passaNoFiltro(c: Contratacao, cnaes: CnaeTermos[] = CNAES_EXEMPLO, regiao = REGIAO_ITABELA) {
  const f = filtrarPorTermos(c, cnaes);
  const brasilTodo = f.tipos.includes("equipamento") || f.tipos.includes("servico_remoto");
  const presencial = f.tipos.includes("servico_presencial");
  const regional = presencial && naRegiao(c, regiao);
  return {
    ...f,
    passou: brasilTodo || regional,
    /** Casou só com serviço presencial, mas fora da região. */
    presencialForaDaRegiao: presencial && !brasilTodo && !regional,
    equipamento: f.tipos.includes("equipamento"),
    servicoRegional: regional,
    servicoRemoto: f.tipos.includes("servico_remoto"),
  };
}
