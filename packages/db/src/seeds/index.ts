import { criarDb } from "../cliente.js";
import { semearExemplo } from "./exemplo.js";
import { semearMunicipios } from "./municipios.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Defina DATABASE_URL (veja .env.example).");
const { db, pool } = criarDb(url);
console.log(`${await semearMunicipios(db)} municípios.`);
console.log(`Empresa de exemplo: id ${await semearExemplo(db)}.`);
await pool.end();
