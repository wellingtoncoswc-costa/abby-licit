/**
 * CNAEs de exemplo do escopo, com termos de incluir e de excluir. Rascunho: os definitivos
 * saem dos CNAEs confirmados com o contador (etapa 4 do plano).
 */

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
