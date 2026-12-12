/**
 * Filtro por termos do spike: os 5 CNAEs de exemplo do escopo, cada um com termos de
 * incluir e de excluir. As listas são um primeiro rascunho para medir volume; as
 * definitivas saem dos CNAEs confirmados com o contador (etapa 4 do plano).
 */
import type { Contratacao } from "./tipos.js";

/**
 * equipamento e servico_remoto são buscados no Brasil todo;
 * servico_presencial só na região de Itabela.
 */
export type TipoCnae = "equipamento" | "servico_presencial" | "servico_remoto";

export interface CnaeTermos {
  codigo: string;
  descricao: string;
  tipo: TipoCnae;
  incluir: string[];
  excluir: string[];
  /**
   * Só para equipamento: o casamento vale apenas quando o objeto é uma compra, ou
   * quando não tem cara de serviço. Sem isso, "manutenção de impressoras" casaria como
   * equipamento e entraria no Brasil todo.
   */
  exigeCompra?: boolean;
}

const PALAVRAS_COMPRA = ["aquisicao", "compra", "fornecimento", "registro de precos"];
const PALAVRAS_SERVICO = ["manutencao", "servico", "locacao", "conserto", "reparo", "recarga", "instalacao", "implantacao", "prestacao", "assistencia tecnica"];

export const CNAES_EXEMPLO: CnaeTermos[] = [
  {
    codigo: "6209-1/00",
    descricao: "Suporte técnico, manutenção e outros serviços em tecnologia da informação",
    tipo: "servico_presencial",
    incluir: [
      "suporte tecnico em informatica",
      "suporte tecnico de informatica",
      "suporte em tecnologia da informacao",
      "servicos de tecnologia da informacao",
      "servicos de informatica",
      "manutencao de rede",
      "rede logica",
      "cabeamento estruturado",
      "help desk",
      "service desk",
      "outsourcing de impressao",
      "locacao de impressoras",
      "locacao de computadores",
    ],
    excluir: ["rede de esgoto", "rede de agua", "rede eletrica", "rede de distribuicao de energia"],
  },
  {
    codigo: "9511-8/00",
    descricao: "Reparação e manutenção de computadores e de equipamentos periféricos",
    tipo: "servico_presencial",
    incluir: [
      "manutencao de computadores",
      "manutencao de microcomputadores",
      "manutencao de impressoras",
      "manutencao preventiva e corretiva de equipamentos de informatica",
      "manutencao de equipamentos de informatica",
      "assistencia tecnica de informatica",
      "conserto de computadores",
      "recarga de cartuchos",
      "recarga de toner",
      "manutencao de notebooks",
      "manutencao de nobreak",
    ],
    excluir: ["manutencao de veiculos", "manutencao predial", "ar condicionado", "equipamentos odontologicos", "equipamentos hospitalares"],
  },
  {
    codigo: "6201-5/01",
    descricao: "Desenvolvimento de programas de computador sob encomenda",
    tipo: "servico_remoto",
    incluir: [
      "desenvolvimento de software",
      "desenvolvimento de sistema",
      "desenvolvimento de aplicativo",
      "desenvolvimento de site",
      "desenvolvimento de portal",
      "fabrica de software",
      "sistema de gestao",
      "licenca de uso de software",
      "locacao de software",
      "software de gestao",
      "sistema integrado de gestao",
      "portal da transparencia",
      "site institucional",
    ],
    excluir: ["sistema de abastecimento de agua", "sistema de esgotamento", "sistema de iluminacao", "sistema viario"],
  },
  {
    codigo: "4751-2/01",
    descricao: "Comércio varejista especializado de equipamentos e suprimentos de informática",
    tipo: "equipamento",
    exigeCompra: true,
    incluir: [
      "aquisicao de computadores",
      "aquisicao de microcomputadores",
      "aquisicao de notebooks",
      "aquisicao de equipamentos de informatica",
      "equipamentos de informatica",
      "material de informatica",
      "suprimentos de informatica",
      "computador desktop",
      "notebook",
      "impressora",
      "monitor",
      "nobreak",
      "tablet",
      "toner",
      "cartucho",
      "switch",
      "roteador",
      "projetor multimidia",
      "periféricos de informatica",
    ],
    excluir: ["monitor cardiaco", "monitor multiparametrico", "monitor de sinais vitais", "monitor de pressao", "monitor fetal", "roteador cnc"],
  },
  {
    codigo: "6190-6/99",
    descricao: "Outras atividades de telecomunicações não especificadas anteriormente",
    tipo: "servico_presencial",
    incluir: [
      "fibra optica",
      "link de internet",
      "link dedicado",
      "acesso a internet",
      "servico de internet",
      "conectividade",
      "radio enlace",
      "wi-fi",
      "wifi",
      "telefonia ip",
      "central telefonica",
      "pabx",
      "cftv",
      "videomonitoramento",
      "camera de seguranca",
    ],
    excluir: ["telefonia movel pessoal"],
  },
];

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
