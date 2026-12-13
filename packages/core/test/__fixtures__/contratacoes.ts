/**
 * Contratações FICTÍCIAS no formato da API de consultas do PNCP, para os testes.
 * Órgãos, CNPJs, valores e objetos são inventados; não são dados reais do PNCP.
 */
import type { Contratacao } from "../../src/pncp/tipos.js";

let seq = 0;
function c(p: Partial<Contratacao> & Pick<Contratacao, "objetoCompra" | "modalidadeId" | "dataPublicacaoPncp">, uf = "SP", mun = "Campinas", esfera = "M"): Contratacao {
  seq++;
  const cnpj = String(10_000_000_000_000 + seq).padStart(14, "0");
  return {
    numeroControlePNCP: `${cnpj}-1-${String(seq).padStart(6, "0")}/2026`,
    anoCompra: 2026,
    sequencialCompra: seq,
    orgaoEntidade: { cnpj, razaoSocial: `ÓRGÃO FICTÍCIO ${seq}`, esferaId: esfera, poderId: "E" },
    unidadeOrgao: { ufSigla: uf, municipioNome: mun, codigoIbge: null, nomeUnidade: "UNIDADE" },
    valorTotalEstimado: 50_000,
    orcamentoSigilosoCodigo: 1,
    orcamentoSigilosoDescricao: "Compra sem sigilo",
    ...p,
  };
}

const D1 = "2026-12-07T10:00:00"; // segunda
const D2 = "2026-12-08T10:00:00"; // terça
const D6 = "2026-12-12T10:00:00"; // sábado

export const FIXTURE: Contratacao[] = [
  // Passam: equipamento no Brasil todo
  c({ objetoCompra: "Aquisição de computadores desktop e notebooks para as escolas municipais", modalidadeId: 6, dataPublicacaoPncp: D1 }),
  c({ objetoCompra: "Registro de preços para aquisição de toner e cartuchos para impressoras", modalidadeId: 6, dataPublicacaoPncp: D2 }, "PE", "Recife", "E"),
  c({ objetoCompra: "Compra de nobreaks", modalidadeId: 8, dataPublicacaoPncp: D2, valorTotalEstimado: 0, orcamentoSigilosoDescricao: "Orçamento sigiloso" }, "AM", "Manaus", "F"),
  // Passa: serviço remoto no Brasil todo
  c({ objetoCompra: "Contratação de empresa para desenvolvimento de sistema de gestão escolar", modalidadeId: 4, dataPublicacaoPncp: D1 }, "RS", "Pelotas"),
  // Passam: serviço presencial na região de Itabela
  c({ objetoCompra: "Contratação de empresa para manutenção preventiva e corretiva de equipamentos de informática", modalidadeId: 8, dataPublicacaoPncp: D1 }, "BA", "Eunápolis"),
  c({ objetoCompra: "Implantação de fibra óptica e link de internet para as secretarias", modalidadeId: 6, dataPublicacaoPncp: D2 }, "BA", "Porto Seguro"),
  // Casa com serviço presencial, mas fora da região: descartado
  c({ objetoCompra: "Serviço de manutenção de computadores e impressoras", modalidadeId: 8, dataPublicacaoPncp: D2 }, "MG", "Uberaba"),
  // Exclusões: termos de excluir derrubam o casamento
  c({ objetoCompra: "Aquisição de monitor multiparamétrico para a UTI", modalidadeId: 6, dataPublicacaoPncp: D1 }),
  c({ objetoCompra: "Ampliação da rede de esgoto e manutenção de rede lógica do bairro", modalidadeId: 4, dataPublicacaoPncp: D2 }, "BA", "Itabela"),
  // Não casam
  c({ objetoCompra: "Aquisição de material permanente", modalidadeId: 6, dataPublicacaoPncp: D1 }, "BA", "Itabela"),
  c({ objetoCompra: "Aquisição de gêneros alimentícios para a merenda escolar", modalidadeId: 6, dataPublicacaoPncp: D2 }),
  c({ objetoCompra: "Credenciamento de clínicas médicas para exames de imagem", modalidadeId: 12, dataPublicacaoPncp: D6 }),
];

/** Uma contratação com propostas em aberto (dispensa na região). */
export const FIXTURE_PROPOSTAS: Contratacao[] = [
  c({ objetoCompra: "Dispensa para recarga de toner das impressoras da secretaria de saúde", modalidadeId: 8, dataPublicacaoPncp: D6 }, "BA", "Itabela"),
  c({ objetoCompra: "Dispensa para aquisição de material de limpeza", modalidadeId: 8, dataPublicacaoPncp: D6 }, "BA", "Belmonte"),
];

/** Monta o envelope paginado da API, com `tamanho` registros por página. */
export function paginar(lista: Contratacao[], pagina: number, tamanho: number) {
  const totalPaginas = Math.max(1, Math.ceil(lista.length / tamanho));
  return {
    data: lista.slice((pagina - 1) * tamanho, pagina * tamanho),
    totalRegistros: lista.length,
    totalPaginas,
    numeroPagina: pagina,
    paginasRestantes: Math.max(0, totalPaginas - pagina),
    empty: lista.length === 0,
  };
}

/** fetch falso que serve a FIXTURE como se fosse a API do PNCP. */
export function fetchFalso(publicadas = FIXTURE, propostas = FIXTURE_PROPOSTAS) {
  const chamadas: string[] = [];
  const fn = async (url: string) => {
    chamadas.push(url);
    const u = new URL(url);
    const mod = Number(u.searchParams.get("codigoModalidadeContratacao"));
    const pagina = Number(u.searchParams.get("pagina"));
    const tamanho = Number(u.searchParams.get("tamanhoPagina"));
    const base = u.pathname.endsWith("/proposta") ? propostas : publicadas;
    const lista = base.filter((x) => x.modalidadeId === mod);
    if (!lista.length) return { status: 204, ok: true, text: async () => "" };
    const corpo = JSON.stringify(paginar(lista, pagina, tamanho));
    return { status: 200, ok: true, text: async () => corpo };
  };
  return { fn, chamadas };
}
