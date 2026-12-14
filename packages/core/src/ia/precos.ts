/** Preços em dólares por milhão de tokens, da tabela da Anthropic de novembro de 2026 (de spike/custo.ts). */
export const DATA_TABELA_PRECOS = "2026-11";

export interface PrecoModelo {
  entradaPorMilhao: number;
  saidaPorMilhao: number;
}

export const PRECOS: Record<string, PrecoModelo> = {
  "claude-haiku-5-5": { entradaPorMilhao: 0.1, saidaPorMilhao: 0.5 },
  "claude-sonnet-5-5": { entradaPorMilhao: 2, saidaPorMilhao: 10 },
  "claude-opus-5-5": { entradaPorMilhao: 4, saidaPorMilhao: 20 },
};

export interface UsoTokens {
  /** Entrada sem cache. */
  entrada: number;
  saida: number;
  /** Entrada lida do cache (10% do preço de entrada). */
  cacheLido: number;
  /** Entrada gravada no cache (125% do preço de entrada). */
  cacheCriado: number;
}

/** Custo em USD com 6 casas, como string (a coluna é `numeric(12,6)`). Lote cobra metade. */
export function calcularCusto(modelo: string, uso: UsoTokens, lote = false): string {
  const p = PRECOS[modelo];
  if (!p) throw new Error(`Modelo sem preço na tabela (${DATA_TABELA_PRECOS}): ${modelo}. Atualize packages/core/src/ia/precos.ts.`);
  const usd =
    (uso.entrada * p.entradaPorMilhao +
      uso.cacheCriado * p.entradaPorMilhao * 1.25 +
      uso.cacheLido * p.entradaPorMilhao * 0.1 +
      uso.saida * p.saidaPorMilhao) /
    1_000_000;
  return (lote ? usd / 2 : usd).toFixed(6);
}
