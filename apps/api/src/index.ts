import { sql } from "drizzle-orm";
import { Redis } from "ioredis";
import { criarArmazenamentoS3, lerConfig } from "@abby-licit/core";
import { criarDb } from "@abby-licit/db";
import { SessoesRedis } from "./auth/sessao.js";
import { criarServidor } from "./servidor.js";

const config = lerConfig();
const { db } = criarDb(config.DATABASE_URL);
const redis = new Redis(config.REDIS_URL);

const app = await criarServidor({
  db,
  sessoes: new SessoesRedis(redis),
  segredo: config.SESSAO_SEGREDO,
  armazenamento: criarArmazenamentoS3(config),
  webOrigem: config.WEB_ORIGEM,
  cookieSeguro: process.env.NODE_ENV === "production",
  log: true,
  verificacoes: {
    banco: () => db.execute(sql`select 1`),
    redis: () => redis.ping(),
    // Qualquer resposta HTTP do endpoint S3 (até 403) indica que o armazenamento está de pé.
    armazenamento: () => fetch(config.S3_ENDPOINT, { signal: AbortSignal.timeout(3000) }),
  },
});

const encerrar = async () => {
  await app.close();
  redis.disconnect();
  process.exit(0);
};
process.on("SIGTERM", encerrar);
process.on("SIGINT", encerrar);

await app.listen({ port: config.API_PORTA, host: "0.0.0.0" });
