import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import { z } from "zod";
import type { Db } from "@abby-licit/db";
import { ErroApi, validar } from "../erros.js";
import { COOKIE, idDaSessao, naoAutenticado } from "./contexto.js";
import { VALIDADE_SESSAO_S, type Sessoes } from "./sessao.js";

const login = z.object({ email: z.string().email(), senha: z.string().min(1) });

export interface OpcoesAuth {
  db: Db;
  sessoes: Sessoes;
  cookieSeguro: boolean;
  limiteLogin: number;
}

// Hash de uma senha qualquer, para gastar o mesmo tempo quando o e-mail não existe.
const hashFalso = argon2.hash("senha-que-ninguem-usa");

export function rotasAuth(app: FastifyInstance, o: OpcoesAuth) {
  app.post(
    "/auth/login",
    { config: { rateLimit: { max: o.limiteLogin, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const { email, senha } = validar(login, req.body);
      const u = await o.db.query.usuario.findFirst({
        where: (t, { eq }) => eq(t.email, email.trim().toLowerCase()),
      });
      const ok = await argon2.verify(u?.senhaHash ?? (await hashFalso), senha);
      if (!u || !u.ativo || !ok) {
        throw new ErroApi(401, "credenciais_invalidas", "E-mail ou senha incorretos.");
      }
      const id = await o.sessoes.criar(u.id);
      return reply
        .setCookie(COOKIE, id, {
          path: "/",
          httpOnly: true,
          secure: o.cookieSeguro,
          sameSite: "lax",
          signed: true,
          maxAge: VALIDADE_SESSAO_S,
        })
        .send({ usuario: { id: u.id, nome: u.nome, email: u.email } });
    },
  );

  app.post("/auth/logout", async (req, reply) => {
    const id = idDaSessao(req);
    if (id) await o.sessoes.apagar(id);
    return reply.clearCookie(COOKIE, { path: "/" }).status(204).send();
  });

  app.get("/auth/eu", async (req) => {
    const id = idDaSessao(req);
    const usuarioId = id ? await o.sessoes.ler(id) : null;
    if (!usuarioId) throw naoAutenticado();
    const u = await o.db.query.usuario.findFirst({ where: (t, { eq }) => eq(t.id, usuarioId) });
    if (!u || !u.ativo) throw naoAutenticado();
    return { usuario: { id: u.id, nome: u.nome, email: u.email } };
  });
}
