import type { FastifyRequest } from "fastify";
import type { Db } from "@abby-licit/db";
import { ErroApi } from "../erros.js";
import type { Sessoes } from "./sessao.js";

export const COOKIE = "abby_sessao";

declare module "fastify" {
  interface FastifyRequest {
    usuarioId: number;
    empresaId: number;
  }
}

export const naoAutenticado = () => new ErroApi(401, "nao_autenticado", "Entre para continuar.");

/** Lê o id da sessão do cookie assinado; null se ausente ou adulterado. */
export function idDaSessao(req: FastifyRequest): string | null {
  const bruto = req.cookies[COOKIE];
  if (!bruto) return null;
  const r = req.unsignCookie(bruto);
  return r.valid ? r.value : null;
}

/** preHandler: exige sessão válida e resolve usuário e empresa ativa (a primeira do usuário). */
export const exigirSessao =
  (db: Db, sessoes: Sessoes) => async (req: FastifyRequest) => {
    const id = idDaSessao(req);
    const usuarioId = id ? await sessoes.ler(id) : null;
    if (!usuarioId) throw naoAutenticado();
    const vinculo = await db.query.usuarioEmpresa.findFirst({
      where: (t, { eq }) => eq(t.usuarioId, usuarioId),
      orderBy: (t, { asc }) => asc(t.empresaId),
    });
    if (!vinculo) throw new ErroApi(403, "sem_empresa", "Este usuário não está ligado a nenhuma empresa.");
    req.usuarioId = usuarioId;
    req.empresaId = vinculo.empresaId;
  };
