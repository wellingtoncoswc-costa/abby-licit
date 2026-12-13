import { boolean, integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { id, marcas } from "./comum.js";

export const execucaoColeta = pgTable("execucao_coleta", {
  id: id(),
  fonte: text("fonte").notNull(),
  tipoJob: text("tipo_job").notNull(),
  parametros: jsonb("parametros"),
  paginas: integer("paginas").notNull().default(0),
  novos: integer("novos").notNull().default(0),
  atualizados: integer("atualizados").notNull().default(0),
  falhas: jsonb("falhas"),
  duracaoMs: integer("duracao_ms"),
  sucesso: boolean("sucesso").notNull().default(true),
  ...marcas,
});
