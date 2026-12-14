import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { id, marcas } from "./comum.js";
import { edital } from "./edital.js";
import { empresa } from "./empresa.js";

export const finalidadeIaEnum = pgEnum("finalidade_ia", [
  "classificacao",
  "ficha",
  "diario",
  "documento",
  "cotacao",
  "proposta",
]);
export const nivelFichaEnum = pgEnum("nivel_ficha", ["resumida", "completa"]);

export const chamadaIa = pgTable(
  "chamada_ia",
  {
    id: id(),
    empresaId: integer("empresa_id").references(() => empresa.id, { onDelete: "cascade" }),
    finalidade: finalidadeIaEnum("finalidade").notNull(),
    modelo: text("modelo").notNull(),
    tokensEntrada: integer("tokens_entrada").notNull().default(0),
    tokensSaida: integer("tokens_saida").notNull().default(0),
    tokensCache: integer("tokens_cache").notNull().default(0),
    custoUsd: numeric("custo_usd", { precision: 12, scale: 6 }).notNull().default("0"),
    duracaoMs: integer("duracao_ms"),
    sucesso: boolean("sucesso").notNull(),
    erro: text("erro"),
    ...marcas,
  },
  (t) => [index("chamada_ia_criado_em_idx").on(t.criadoEm)],
);

export const classificacao = pgTable(
  "classificacao",
  {
    id: id(),
    editalId: integer("edital_id")
      .notNull()
      .references(() => edital.id, { onDelete: "cascade" }),
    empresaId: integer("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "cascade" }),
    hashEntrada: text("hash_entrada").notNull(),
    cnaes: jsonb("cnaes").$type<{ codigo: string; encaixe: string }[]>().notNull(),
    tipo: text("tipo"),
    loteMisto: boolean("lote_misto").notNull().default(false),
    motivo: text("motivo"),
    modelo: text("modelo"),
    chamadaIaId: integer("chamada_ia_id").references(() => chamadaIa.id, { onDelete: "set null" }),
    ...marcas,
  },
  (t) => [unique().on(t.editalId, t.empresaId, t.hashEntrada)],
);

export const ficha = pgTable(
  "ficha",
  {
    id: id(),
    editalId: integer("edital_id")
      .notNull()
      .references(() => edital.id, { onDelete: "cascade" }),
    nivel: nivelFichaEnum("nivel").notNull(),
    dados: jsonb("dados").notNull(),
    modelo: text("modelo"),
    chamadaIaId: integer("chamada_ia_id").references(() => chamadaIa.id, { onDelete: "set null" }),
    ...marcas,
  },
  (t) => [unique().on(t.editalId, t.nivel)],
);

/** Lotes da Message Batches API ainda por ler: um lote por edital e empresa (classificação não urgente). */
export const loteIa = pgTable(
  "lote_ia",
  {
    id: id(),
    loteId: text("lote_id").notNull().unique(),
    empresaId: integer("empresa_id")
      .notNull()
      .references(() => empresa.id, { onDelete: "cascade" }),
    editalId: integer("edital_id")
      .notNull()
      .references(() => edital.id, { onDelete: "cascade" }),
    finalidade: finalidadeIaEnum("finalidade").notNull(),
    modelo: text("modelo").notNull(),
    hashEntrada: text("hash_entrada").notNull(),
    lidoEm: timestamp("lido_em", { withTimezone: true }),
    ...marcas,
  },
  (t) => [index("lote_ia_pendente_idx").on(t.lidoEm)],
);
