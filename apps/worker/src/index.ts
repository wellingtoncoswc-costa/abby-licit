import { Worker } from "bullmq";
import { ClientePncp, criarArmazenamentoS3, criarColetorImap, criarSdk, lerConfig, registrarColetor } from "@abby-licit/core";
import { criarArmazemIa, criarDb } from "@abby-licit/db";
import { classificarEdital, recolherLotes } from "./jobs/classificacao.js";
import { alertaImediato, avisosDePrazo, avisosDoSistema, resumoDiario } from "./jobs/alertas.js";
import { ouvirComandos } from "./jobs/comandos.js";
import { lerTodasAsFontes } from "./jobs/diario.js";
import { verificarColeta } from "./jobs/monitoramento.js";
import { gerarSugestoes } from "./jobs/sugestoes.js";
import { gerarFicha } from "./jobs/ficha.js";
import { calcularEdital, recalcularDesatualizados } from "./jobs/ranking.js";
import { triarEdital } from "./jobs/triagem.js";
import { registrarAgenda } from "./agenda.js";
import { conexaoRedis, criarFilas, FILAS, type JobClassificacao, type JobRanking, type JobTriagem } from "./filas.js";
import {
  criarDeps,
  criarDepsClassificacao,
  criarDepsDiario,
  criarDepsFicha,
  criarDepsRanking,
  criarDepsTriagem,
  processarPropostas,
  processarPublicadas,
  type DadosPropostas,
  type DadosPublicadas,
} from "./processadores.js";

registrarColetor(criarColetorImap());
const inicio = new Date();
const config = lerConfig();
const { db, pool } = criarDb(config.DATABASE_URL);
const connection = conexaoRedis(config.REDIS_URL);
const filas = criarFilas(connection);
const cliente = new ClientePncp({ log: console.log });
const deps = criarDeps(db, filas, console.log, cliente);
const depsTriagem = criarDepsTriagem(db, filas, cliente);
const depsRanking = criarDepsRanking(db, filas);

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
  new Worker(
    FILAS.ranking,
    async (job) => {
      if (job.name === "recalcular") return recalcularDesatualizados(depsRanking);
      if (job.name === "sugerir-termos") return gerarSugestoes(db);
      if (job.name === "monitorar") return verificarColeta({ db, inicio });
      return calcularEdital(depsRanking, job.data as JobRanking);
    },
    { connection, concurrency: 2 },
  ),
];
// Diários em PDF precisam da IA; fontes em API (Itabela, pela IMAP) não, então esta fila sobe sempre.
const ia = config.ANTHROPIC_API_KEY ? { sdk: criarSdk(config.ANTHROPIC_API_KEY), armazem: criarArmazemIa(db, config.FUSO) } : null;
const armazenamento = criarArmazenamentoS3(config);
const depsDiario = criarDepsDiario(db, filas, ia, config.IA_MODELO_TRIAGEM, armazenamento);
workers.push(new Worker(FILAS.diario, async () => lerTodasAsFontes(depsDiario), { connection, concurrency: 1 }));
// Sem chave não há classificação: a fila fica esperando em vez de falhar cada edital.
if (ia) {
  const depsClassificacao = criarDepsClassificacao(db, filas, ia, config.IA_MODELO_TRIAGEM);
  const depsFicha = criarDepsFicha(db, filas, ia, config.IA_MODELO_LEITURA, armazenamento, cliente);
  // Baixa arquivos do PNCP: uma ficha por vez.
  workers.push(new Worker(FILAS.ficha, async (job) => gerarFicha(depsFicha, job.data as JobRanking), { connection, concurrency: 1 }));
  workers.push(
    new Worker(
      FILAS.classificacao,
      async (job) =>
        job.name === "recolher-lotes" ? recolherLotes(depsClassificacao) : classificarEdital(depsClassificacao, job.data as JobClassificacao),
      { connection, concurrency: 3 },
    ),
  );
} else console.warn("ANTHROPIC_API_KEY ausente: a classificação por IA não roda.");
// Sem token do bot não há alerta: a fila `alerta` fica esperando, e os jobs não se perdem.
const parar = new AbortController();
if (config.TELEGRAM_BOT_TOKEN) {
  const telegram = { token: config.TELEGRAM_BOT_TOKEN };
  const depsAlertas = { db, telegram, log: console.log };
  workers.push(
    new Worker(
      FILAS.alerta,
      async (job) => {
        if (job.name === "resumo") return resumoDiario(depsAlertas, (job.data as { empresaId: number }).empresaId);
        if (job.name === "prazos") return avisosDePrazo(depsAlertas);
        if (job.name === "sistema") return avisosDoSistema(depsAlertas);
        return alertaImediato(depsAlertas, job.data as JobRanking);
      },
      { connection, concurrency: 1 },
    ),
  );
  void ouvirComandos({ db, telegram, log: console.log }, parar.signal);
} else console.warn("TELEGRAM_BOT_TOKEN ausente: os alertas e os comandos do Telegram não rodam.");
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
  parar.abort();
  await Promise.all(workers.map((w) => w.close()));
  await Promise.all(Object.values(filas).map((f) => f.close()));
  await pool.end();
  process.exit(0);
}
process.on("SIGTERM", encerrar);
process.on("SIGINT", encerrar);
