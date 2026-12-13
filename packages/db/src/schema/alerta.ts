import { integer, jsonb, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { id, marcas } from "./comum.js";
import { empresa } from "./empresa.js";

export const tipoAlertaEnum = pgEnum("tipo_alerta", [
  "resumo",
  "imediato",
  "dispensa",
  "prazo",
  "sistema",
]);
export const situacaoAlertaEnum = pgEnum("situacao_alerta", ["pendente", "enviado", "falhou"]);

export const alerta = pgTable("alerta", {
  id: id(),
  empresaId: integer("empresa_id")
    .notNull()
    .references(() => empresa.id, { onDelete: "cascade" }),
  tipo: tipoAlertaEnum("tipo").notNull(),
  editais: integer("editais").array().notNull().default([]),
  modeloWhatsapp: text("modelo_whatsapp"),
  payload: jsonb("payload"),
  situacao: situacaoAlertaEnum("situacao").notNull().default("pendente"),
  erro: text("erro"),
  enviadoEm: timestamp("enviado_em", { withTimezone: true }),
  ...marcas,
});
