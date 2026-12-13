import type { FastifyError, FastifyInstance } from "fastify";
import { ZodError, type ZodType } from "zod";

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export const naoEncontrado = (o = "Registro") => new ErroApi(404, "nao_encontrado", `${o} não encontrado.`);

/** Valida com zod e devolve 400 em português. */
export function validar<T>(esquema: ZodType<T>, dados: unknown): T {
  const r = esquema.safeParse(dados);
  if (r.success) return r.data;
  const detalhe = r.error.issues.map((i) => `${i.path.join(".") || "corpo"}: ${i.message}`).join("; ");
  throw new ErroApi(400, "entrada_invalida", `Dados inválidos (${detalhe}).`);
}

export function registrarErros(app: FastifyInstance) {
  app.setErrorHandler((erro: FastifyError | ErroApi | ZodError, req, reply) => {
    if (erro instanceof ErroApi) {
      return reply.status(erro.status).send({ erro: { codigo: erro.codigo, mensagem: erro.message } });
    }
    const status = "statusCode" in erro && erro.statusCode ? erro.statusCode : 500;
    if (status === 429) {
      return reply.status(429).send({
        erro: { codigo: "muitas_tentativas", mensagem: "Muitas tentativas. Aguarde um pouco e tente de novo." },
      });
    }
    if (status >= 500) req.log.error(erro);
    const mensagem = status >= 500 ? "Erro interno." : "Requisição inválida.";
    return reply.status(status).send({ erro: { codigo: status >= 500 ? "erro_interno" : "requisicao_invalida", mensagem } });
  });
  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ erro: { codigo: "rota_inexistente", mensagem: "Rota não encontrada." } }),
  );
}
