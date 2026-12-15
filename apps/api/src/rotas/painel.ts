import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { REGIOES_UF, type Armazenamento } from "@abby-licit/core";
import {
  arquivoDaEmpresa,
  decidirSugestao,
  desfazerFeedback,
  detalheEdital,
  listarEditais,
  registrarFeedback,
  saudeDoPainel,
  sugestoesPendentes,
  type Db,
} from "@abby-licit/db";
import { ErroApi, naoEncontrado, validar } from "../erros.js";

const id = z.coerce.number().int().positive();
const booleano = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");
const dinheiro = z.string().regex(/^\d+(\.\d{1,2})?$/);

const consulta = z.object({
  aba: z.enum(["ativos", "descartados", "marcados"]).default("ativos"),
  ordem: z.enum(["nota", "prazo"]).default("nota"),
  tipo: z.string().min(1).optional(),
  uf: z.string().length(2).toUpperCase().optional(),
  regiao: z.enum(Object.keys(REGIOES_UF) as [keyof typeof REGIOES_UF]).optional(),
  raio: z.coerce.number().int().min(0).max(5000).optional(),
  modalidade: z.coerce.number().int().optional(),
  dispensa: booleano.optional(),
  fonte: z.enum(["pncp", "diario"]).optional(),
  busca: z.string().trim().min(1).max(100).optional(),
  valorMin: dinheiro.optional(),
  valorMax: dinheiro.optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(50).default(20),
});

const feedbackCorpo = z.object({ valor: z.enum(["serve", "nao_serve", "descartado"]) }).strict();

const idParam = (req: FastifyRequest) => validar(id, (req.params as Record<string, unknown>).id);

export function rotasPainel(app: FastifyInstance, db: Db, armazenamento?: Armazenamento) {
  app.get("/editais", async (req) => listarEditais(db, req.empresaId, validar(consulta, req.query)));

  app.get("/editais/:id", async (req) => {
    const d = await detalheEdital(db, idParam(req), req.empresaId);
    if (!d) throw naoEncontrado("Edital");
    return d;
  });

  // A tela só marca e desfaz; o histórico fica na tabela.
  app.post("/editais/:id/feedback", async (req, reply) => {
    const editalId = idParam(req);
    const { valor } = validar(feedbackCorpo, req.body);
    if (!(await detalheEdital(db, editalId, req.empresaId))) throw naoEncontrado("Edital");
    await registrarFeedback(db, { editalId, empresaId: req.empresaId, valor, usuarioId: req.usuarioId });
    return reply.status(204).send();
  });

  app.delete("/editais/:id/feedback", async (req, reply) => {
    await desfazerFeedback(db, idParam(req), req.empresaId);
    return reply.status(204).send();
  });

  // O PDF sai por aqui (e não por link do armazenamento) para valer a sessão; o navegador abre na página por `#page=N`.
  app.get("/arquivos/:id", async (req, reply) => {
    if (!armazenamento) throw new ErroApi(503, "sem_armazenamento", "O armazenamento de arquivos não está configurado.");
    const a = await arquivoDaEmpresa(db, idParam(req), req.empresaId);
    if (!a) throw naoEncontrado("Arquivo");
    const bytes = await armazenamento.get(a.chave);
    return reply.type("application/pdf").header("content-disposition", "inline").send(Buffer.from(bytes));
  });

  // Sugestões de termos a partir do feedback (T20): você decide, o filtro só muda depois do "aceitar".
  app.get("/cnaes/:id/sugestoes", (req) => sugestoesPendentes(db, req.empresaId, idParam(req)));
  for (const [caminho, aceitar] of [["aceitar", true], ["recusar", false]] as const) {
    app.post(`/sugestoes/:id/${caminho}`, async (req, reply) => {
      if (!(await decidirSugestao(db, req.empresaId, idParam(req), aceitar))) throw naoEncontrado("Sugestão");
      return reply.status(204).send();
    });
  }

  app.get("/painel/saude", (req) => saudeDoPainel(db, req.empresaId));
}
