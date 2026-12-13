import { integer, timestamp } from "drizzle-orm/pg-core";

export const marcas = {
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
