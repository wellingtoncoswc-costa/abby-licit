import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import type { Armazenamento } from "@abby-licit/core";
import type { Db } from "@abby-licit/db";
import { exigirSessao } from "./auth/contexto.js";
import { rotasAuth } from "./auth/rotas.js";
import type { Sessoes } from "./auth/sessao.js";
import { registrarErros } from "./erros.js";
import { rotasDados } from "./rotas/dados.js";
import { rotasPainel } from "./rotas/painel.js";
import { rotasRegiao } from "./rotas/regiao.js";

export interface OpcoesServidor {
  db: Db;
  sessoes: Sessoes;
  segredo: string;
  /** Para abrir os PDFs dos editais; sem ele, a rota de arquivos responde 503. */
  armazenamento?: Armazenamento;
  webOrigem: string;
  /** Dependências checadas por GET /saude: cada uma lança se estiver fora do ar. */
  verificacoes?: Record<string, () => Promise<unknown>>;
  cookieSeguro?: boolean;
  limiteLogin?: number;
  log?: boolean;
}

export async function criarServidor(o: OpcoesServidor) {
  const app = Fastify({ logger: o.log ?? false, trustProxy: true });
  registrarErros(app);
  await app.register(helmet);
  await app.register(cors, { origin: o.webOrigem, credentials: true });
  await app.register(cookie, { secret: o.segredo });
  await app.register(rateLimit, { global: false });

  app.get("/saude", async (_req, reply) => {
    const estado: Record<string, string> = {};
    await Promise.all(
      Object.entries(o.verificacoes ?? {}).map(async ([nome, f]) => {
        try {
          await f();
          estado[nome] = "ok";
        } catch (e) {
          estado[nome] = `falhou: ${e instanceof Error ? e.message : String(e)}`;
        }
      }),
    );
    const ok = Object.values(estado).every((v) => v === "ok");
    return reply.status(ok ? 200 : 503).send({ ok, ...estado });
  });

  rotasAuth(app, {
    db: o.db,
    sessoes: o.sessoes,
    cookieSeguro: o.cookieSeguro ?? true,
    limiteLogin: o.limiteLogin ?? 5,
  });

  await app.register(async (protegido) => {
    protegido.addHook("preHandler", exigirSessao(o.db, o.sessoes));
    rotasDados(protegido, o.db);
    rotasRegiao(protegido, o.db);
    rotasPainel(protegido, o.db, o.armazenamento);
  });

  return app;
}
