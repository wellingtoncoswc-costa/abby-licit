import type { UsoTokens } from "./precos.js";

export interface RegistroChamada {
  empresaId: number;
  finalidade: "classificacao" | "ficha" | "diario" | "documento" | "cotacao" | "proposta";
  modelo: string;
  uso: UsoTokens;
  custoUsd: string;
  duracaoMs: number | null;
  sucesso: boolean;
  erro?: string;
}

/** O que a IA precisa do banco; o `packages/db` implementa, o core fica sem dependência dele. */
export interface ArmazemIa {
  /** Grava em `chamada_ia` e devolve o id. */
  registrar(c: RegistroChamada): Promise<number>;
  /** Custo em USD do dia (fuso de `America/Bahia`), de `chamada_ia`. */
  gastoDoDia(empresaId: number): Promise<string>;
  /** `configuracao.teto_custo_ia_dia`, em USD. */
  tetoDoDia(empresaId: number): Promise<string>;
  /** Cria um `alerta` do tipo `sistema` se ainda não existe um com esta chave. */
  alertarUmaVez(empresaId: number, chave: string, mensagem: string): Promise<void>;
}
