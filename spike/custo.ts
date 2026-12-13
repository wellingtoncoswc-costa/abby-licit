/**
 * Projeção do custo da classificação pela IA.
 *
 * Preços por milhão de tokens da API do Claude, da tabela da Anthropic de novembro de
 * 2026. Confira em https://platform.claude.com/docs/en/about-claude/pricing
 * antes de decidir o teto, porque preço muda.
 */

export interface PrecoModelo {
  id: string;
  nome: string;
  entradaPorMilhao: number;
  saidaPorMilhao: number;
  observacao?: string;
}

export const PRECOS: Record<"menor" | "medio" | "maior", PrecoModelo> = {
  menor: {
    id: "claude-haiku-5-5",
    nome: "Claude Haiku 5.5",
    entradaPorMilhao: 0.1,
    saidaPorMilhao: 0.5,
    observacao: "preço para pedidos de até 100 mil tokens, o caso da triagem",
  },
  medio: { id: "claude-sonnet-5-5", nome: "Claude Sonnet 5.5", entradaPorMilhao: 2, saidaPorMilhao: 10 },
  maior: { id: "claude-opus-5-5", nome: "Claude Opus 5.5", entradaPorMilhao: 4, saidaPorMilhao: 20 },
};

/**
 * Estimativa grosseira de tokens para texto em português, usada só quando não há
 * credencial para o endpoint de contagem de tokens (que é gratuito, mas pede chave).
 * Português gasta mais tokens por caractere que inglês; 3 caracteres por token é uma
 * estimativa conservadora (tende a sobrar, não a faltar).
 */
export function estimarTokens(texto: string): number {
  return Math.ceil(texto.length / 3);
}

export interface MedidaTokens {
  /** Média de tokens de entrada por edital. */
  entrada: number;
  /** Média de tokens de saída por edital. */
  saida: number;
  /** "contados" (endpoint de contagem), "medidos" (chamada real) ou "estimados" (heurística). */
  origem: "contados" | "medidos" | "estimados";
  amostra: number;
}

export interface Projecao {
  modelo: PrecoModelo;
  editaisPorDia: number;
  custoPorEdital: number;
  custoPorDia: number;
  custoPorMes: number;
  /** Mesma coisa pela API de lotes (Message Batches), que cobra metade e devolve em até 24 h. */
  custoPorMesLote: number;
}

export function custoPorEdital(t: MedidaTokens, m: PrecoModelo): number {
  return (t.entrada * m.entradaPorMilhao + t.saida * m.saidaPorMilhao) / 1_000_000;
}

export function projetar(editaisPorDia: number, t: MedidaTokens, m: PrecoModelo, diasNoMes = 30): Projecao {
  const porEdital = custoPorEdital(t, m);
  const porDia = porEdital * editaisPorDia;
  return {
    modelo: m,
    editaisPorDia,
    custoPorEdital: porEdital,
    custoPorDia: porDia,
    custoPorMes: porDia * diasNoMes,
    custoPorMesLote: (porDia * diasNoMes) / 2,
  };
}
