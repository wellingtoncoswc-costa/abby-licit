import type { ArmazemIa } from "./armazem.js";

export class ErroTetoIa extends Error {
  constructor(public gasto: number, public teto: number) {
    super(`Teto diário de IA atingido: gasto US$ ${gasto.toFixed(2)} de US$ ${teto.toFixed(2)}.`);
    this.name = "ErroTetoIa";
  }
}

/** Cabe mais uma chamada de `estimativaUsd` dentro do teto do dia? */
export async function podeGastar(a: ArmazemIa, empresaId: number, estimativaUsd = 0) {
  const [gasto, teto] = [Number(await a.gastoDoDia(empresaId)), Number(await a.tetoDoDia(empresaId))];
  return { pode: gasto + estimativaUsd < teto, gasto, teto };
}

/** Depois de gastar: avisa uma vez por dia ao chegar a 80% e a 100% do teto. */
export async function avisarTeto(a: ArmazemIa, empresaId: number, dia: string) {
  const [gasto, teto] = [Number(await a.gastoDoDia(empresaId)), Number(await a.tetoDoDia(empresaId))];
  if (teto <= 0) return;
  for (const pct of [100, 80]) {
    if (gasto >= (teto * pct) / 100) {
      await a.alertarUmaVez(empresaId, `teto-ia-${pct}-${dia}`, `Gasto com IA em ${pct}% do teto do dia (US$ ${gasto.toFixed(2)} de US$ ${teto.toFixed(2)}).`);
      return;
    }
  }
}
