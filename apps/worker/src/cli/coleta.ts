import { parseArgs } from "node:util";
import { lerConfig } from "@abby-licit/core";
import { criarDb } from "@abby-licit/db";
import { conexaoRedis, criarFilas } from "../filas.js";
import { criarDeps, processarPublicadas } from "../processadores.js";

const { values } = parseArgs({ options: { de: { type: "string" }, ate: { type: "string" } } });
const data = /^\d{4}-\d{2}-\d{2}$/;
if (!values.de || !values.ate || !data.test(values.de) || !data.test(values.ate)) {
  console.error("Uso: npm run coleta -- --de AAAA-MM-DD --ate AAAA-MM-DD");
  process.exit(1);
}

const config = lerConfig();
const { db, pool } = criarDb(config.DATABASE_URL);
const filas = criarFilas(conexaoRedis(config.REDIS_URL));
const r = await processarPublicadas(criarDeps(db, filas), { de: values.de, ate: values.ate }, config.FUSO);
console.log("Coleta concluída:", JSON.stringify(r));
await Promise.all(Object.values(filas).map((f) => f.close()));
await pool.end();
