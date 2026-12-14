import { Worker } from "bullmq";
import { ClientePncp, lerConfig } from "@abby-licit/core";
import { criarDb } from "@abby-licit/db";
import { triarEdital } from "./jobs/triagem.js";
import { registrarAgenda } from "./agenda.js";
import { conexaoRedis, criarFilas, FILAS, type JobTriagem } from "./filas.js";
import {
  criarDeps,
  criarDepsTriagem,
  processarPropostas,
  processarPublicadas,
  type DadosPropostas,
  type DadosPublicadas,
} from "./processadores.js";

const config = lerConfig();
const { db, pool } = criarDb(config.DATABASE_URL);
const connection = conexaoRedis(config.REDIS_URL);
const filas = criarFilas(connection);
const cliente = new ClientePncp({ log: console.log });
const deps = criarDeps(db, filas, console.log, cliente);
const depsTriagem = criarDepsTriagem(db, filas, cliente);

// Concorrência 1 por fila: a coleta nunca consulta o PNCP em paralelo consigo mesma.
const workers = [
  new Worker(
    FILAS.coletaPublicadas,
    async (job) => processarPublicadas(deps, job.data as DadosPublicadas, config.FUSO),
    { connection, concurrency: 1 },
  ),
  new Worker(
    FILAS.coletaPropostas,
    async (job) => processarPropostas(deps, job.data as DadosPropostas, config.FUSO),
    { connection, concurrency: 1 },
  ),
  new Worker(FILAS.triagem, async (job) => triarEdital(depsTriagem, (job.data as JobTriagem).editalId), {
    connection,
    // Pode buscar itens no PNCP; uma por vez para não paralelizar a consulta.
    concurrency: 1,
  }),
];
for (const w of workers) {
  w.on("failed", (job, e) => console.error(`[${w.name}] job ${job?.id} falhou: ${e.message}`));
  w.on("completed", (job, r) => console.log(`[${w.name}] job ${job.id}:`, JSON.stringify(r)));
}

await registrarAgenda(filas, db);
// O intervalo de dispensas vem da configuração; relê de tempos em tempos para valer sem reiniciar.
const religar = setInterval(() => registrarAgenda(filas, db).catch((e) => console.error("agenda:", e.message)), 10 * 60_000);
console.log("Worker no ar: coleta de publicadas (1 h) e de propostas (intervalo da configuração).");

/** SIGTERM: para de pegar jobs novos e espera o atual terminar antes de sair. */
async function encerrar() {
  clearInterval(religar);
  await Promise.all(workers.map((w) => w.close()));
  await Promise.all(Object.values(filas).map((f) => f.close()));
  await pool.end();
  process.exit(0);
}
process.on("SIGTERM", encerrar);
process.on("SIGINT", encerrar);
