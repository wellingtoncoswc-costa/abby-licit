import type { z } from "zod";
import type { arquivoSchema, contratacaoSchema, itemSchema } from "./schemas.js";

export type Contratacao = z.infer<typeof contratacaoSchema>;
export type ItemPncp = z.infer<typeof itemSchema>;
export type ArquivoPncp = z.infer<typeof arquivoSchema>;

/** Envelope paginado das consultas de contratações. */
export interface PaginaPncp<T> {
  data: T[];
  totalRegistros: number;
  totalPaginas: number;
  numeroPagina: number;
  paginasRestantes: number;
  empty: boolean;
}

/** Modalidades de interesse definidas no plano. */
export const MODALIDADES: Record<number, string> = {
  4: "Concorrência eletrônica",
  6: "Pregão eletrônico",
  8: "Dispensa",
  12: "Credenciamento",
};

export const ESFERAS: Record<string, string> = {
  F: "Federal",
  E: "Estadual",
  M: "Municipal",
  D: "Distrital",
};
