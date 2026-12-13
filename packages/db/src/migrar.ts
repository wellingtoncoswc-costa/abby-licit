import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { criarDb, type Db } from "./cliente.js";

const pasta = fileURLToPath(new URL("../migrations", import.meta.url));

export const aplicarMigracoes = (db: Db) => migrate(db, { migrationsFolder: pasta });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL (veja .env.example).");
  const { db, pool } = criarDb(url);
  await aplicarMigracoes(db);
  await pool.end();
  console.log("Migrações aplicadas.");
}
