import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index.js";

export type Db = ReturnType<typeof criarDb>["db"];

export function criarDb(url: string) {
  const pool = new pg.Pool({ connectionString: url });
  // Sem este ouvinte, uma conexão ociosa derrubada pelo servidor (reinício, failover) encerra o processo.
  pool.on("error", (e) => console.error("Conexão ociosa do banco falhou:", e.message));
  return { pool, db: drizzle(pool, { schema }) };
}
