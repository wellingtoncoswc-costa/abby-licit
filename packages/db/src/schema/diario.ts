import { boolean, date, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { id, marcas } from "./comum.js";
import { empresa, municipio } from "./empresa.js";

export const fonteDiario = pgTable("fonte_diario", {
  id: id(),
  empresaId: integer("empresa_id")
    .notNull()
    .references(() => empresa.id, { onDelete: "cascade" }),
  municipioIbge: integer("municipio_ibge").references(() => municipio.codigoIbge),
  url: text("url").notNull(),
  formato: text("formato"),
  // Código do órgão na fonte, quando ela é uma API (`cod_orgao_org` da IMAP).
  codigoOrgao: text("codigo_orgao"),
  ativo: boolean("ativo").notNull().default(true),
  ultimaEdicaoEm: timestamp("ultima_edicao_em", { withTimezone: true }),
  ultimaLeituraEm: timestamp("ultima_leitura_em", { withTimezone: true }),
  falhasSeguidas: integer("falhas_seguidas").notNull().default(0),
  ...marcas,
});

export const diarioEdicao = pgTable(
  "diario_edicao",
  {
    id: id(),
    fonteDiarioId: integer("fonte_diario_id")
      .notNull()
      .references(() => fonteDiario.id, { onDelete: "cascade" }),
    data: date("data").notNull(),
    numero: text("numero"),
    url: text("url").notNull(),
    chaveArmazenamento: text("chave_armazenamento"),
    textoExtraido: text("texto_extraido"),
    processadaEm: timestamp("processada_em", { withTimezone: true }),
    ...marcas,
  },
  (t) => [unique().on(t.fonteDiarioId, t.url)],
);
