import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { id, marcas } from "./comum.js";
import { edital } from "./edital.js";
import { empresa, empresaCnae, tipoTermoEnum, usuario } from "./empresa.js";

export const valorFeedbackEnum = pgEnum("valor_feedback", ["serve", "nao_serve", "descartado"]);
export const situacaoSugestaoEnum = pgEnum("situacao_sugestao", ["pendente", "aceita", "recusada"]);

const editalEmpresa = {
  editalId: integer("edital_id")
    .notNull()
    .references(() => edital.id, { onDelete: "cascade" }),
  empresaId: integer("empresa_id")
    .notNull()
    .references(() => empresa.id, { onDelete: "cascade" }),
};

export const triagem = pgTable(
  "triagem",
  {
    ...editalEmpresa,
    passou: boolean("passou").notNull(),
    cnaesPorTermo: text("cnaes_por_termo").array().notNull().default([]),
    motivoDescarte: text("motivo_descarte"),
    ...marcas,
  },
  (t) => [primaryKey({ columns: [t.editalId, t.empresaId] })],
);

export const ranking = pgTable(
  "ranking",
  {
    ...editalEmpresa,
    nota: numeric("nota", { precision: 5, scale: 2 }).notNull(),
    criterios: jsonb("criterios").$type<Record<string, { nota: number; motivo: string; alerta?: boolean; ignorado?: boolean }>>().notNull(),
    eliminado: boolean("eliminado").notNull().default(false),
    motivoEliminacao: text("motivo_eliminacao"),
    calculadoEm: timestamp("calculado_em", { withTimezone: true }).notNull().defaultNow(),
    ...marcas,
  },
  (t) => [
    primaryKey({ columns: [t.editalId, t.empresaId] }),
    index("ranking_empresa_nota_idx").on(t.empresaId, t.nota.desc()),
  ],
);

export const feedback = pgTable("feedback", {
  id: id(),
  ...editalEmpresa,
  usuarioId: integer("usuario_id").references(() => usuario.id, { onDelete: "set null" }),
  valor: valorFeedbackEnum("valor").notNull(),
  observacao: text("observacao"),
  ...marcas,
});

export const sugestaoTermo = pgTable("sugestao_termo", {
  id: id(),
  empresaCnaeId: integer("empresa_cnae_id")
    .notNull()
    .references(() => empresaCnae.id, { onDelete: "cascade" }),
  termo: text("termo").notNull(),
  tipo: tipoTermoEnum("tipo").notNull(),
  evidencias: integer("evidencias").notNull().default(0),
  situacao: situacaoSugestaoEnum("situacao").notNull().default("pendente"),
  ...marcas,
},
// Um termo sugerido uma vez só por CNAE: o recusado fica registrado e não volta.
(t) => [unique().on(t.empresaCnaeId, t.termo, t.tipo)]);
