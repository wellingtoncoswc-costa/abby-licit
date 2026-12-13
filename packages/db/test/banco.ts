import { randomBytes } from "node:crypto";
import pg from "pg";
import { criarDb } from "../src/cliente.js";
import { aplicarMigracoes } from "../src/migrar.js";

/** Cria uma base própria a partir de DATABASE_URL_TESTE, aplica as migrações e a apaga no fim. */
export async function criarBaseDeTeste() {
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL_TESTE });
  await admin.connect();
  const nome = `abby_teste_${randomBytes(4).toString("hex")}`;
  await admin.query(`create database ${nome}`);
  const url = new URL(process.env.DATABASE_URL_TESTE!);
  url.pathname = `/${nome}`;
  const { db, pool } = criarDb(url.toString());
  await aplicarMigracoes(db);
  return {
    db,
    async apagar() {
      await pool.end();
      await admin.query(`drop database ${nome} with (force)`);
      await admin.end();
    },
  };
}
