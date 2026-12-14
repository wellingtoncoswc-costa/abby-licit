import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { normalizar } from "@abby-licit/core";
import {
  cnaeTermo,
  configuracao,
  empresa,
  empresaCnae,
  fonteDiario,
  type Db,
} from "@abby-licit/db";
import { naoEncontrado, validar } from "../erros.js";

const dinheiro = z.string().regex(/^\d+(\.\d{1,2})?$/, "use o formato 1234.56");
const id = z.coerce.number().int().positive();
const idParam = (req: FastifyRequest, nome = "id") =>
  validar(id, (req.params as Record<string, unknown>)[nome]);

const empresaEdicao = z
  .object({
    cnpj: z.string().nullable(),
    razaoSocial: z.string().min(1),
    nomeFantasia: z.string().nullable(),
    porte: z.enum(["ME", "EPP", "MEI"]),
    municipioBaseIbge: z.number().int().nullable(),
    raioKm: z.number().int().min(0),
    valorMin: dinheiro.nullable(),
    valorMax: dinheiro.nullable(),
    contratosSimultaneos: z.number().int().min(0).nullable(),
    atendeFora: z.boolean(),
  })
  .partial()
  .strict();

const cnaeBase = z.object({
  codigo: z.string().min(1),
  descricao: z.string().min(1),
  principal: z.boolean().default(false),
  tipo: z.enum(["servico_presencial", "servico_remoto", "equipamento"]),
  exigeCompra: z.boolean().default(false),
});

const termoNovo = z.object({
  termo: z.string().min(1),
  tipo: z.enum(["incluir", "excluir"]),
});

const peso = z.number().min(0).max(100);
const configEdicao = z
  .object({
    pesos: z
      .object({
        encaixe: peso,
        me_epp: peso,
        distancia: peso,
        valor: peso,
        prazo: peso,
        documentos: peso,
      })
      .strict(),
    corteFicha: z.number().int().min(0).max(100),
    limiteAlertaImediato: z.number().int().min(0).max(100),
    horaResumo: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM"),
    telegramChatId: z.string().regex(/^-?\d{1,20}$/, "use só o número do chat").nullable(),
    modalidades: z.array(z.number().int()),
    esferas: z.array(z.enum(["F", "E", "M", "D"])),
    tiposOrgao: z.array(z.enum(["prefeitura", "camara", "autarquia", "estado", "federal", "outro"])),
    tetoMeEpp: dinheiro.nullable(),
    tetoCustoIaDia: dinheiro,
    intervaloDispensasMin: z.number().int().min(1),
    usarLote: z.boolean(),
  })
  .partial()
  .strict();

const diarioBase = z.object({
  municipioIbge: z.number().int().nullable().default(null),
  url: z.string().url(),
  formato: z.string().nullable().default(null),
  codigoOrgao: z.string().trim().min(1).nullable().default(null),
  ativo: z.boolean().default(true),
});

export function rotasDados(app: FastifyInstance, db: Db) {
  // Empresa ---------------------------------------------------------------
  app.get("/empresa", async (req) => {
    const e = await db.query.empresa.findFirst({ where: (t, { eq }) => eq(t.id, req.empresaId) });
    return e!;
  });
  app.put("/empresa", async (req) => {
    const dados = validar(empresaEdicao, req.body);
    const [e] = await db.update(empresa).set(dados).where(eq(empresa.id, req.empresaId)).returning();
    return e!;
  });

  // CNAEs -----------------------------------------------------------------
  const cnaeDaEmpresa = async (req: FastifyRequest) => {
    const c = await db.query.empresaCnae.findFirst({
      where: (t, { and, eq }) => and(eq(t.id, idParam(req)), eq(t.empresaId, req.empresaId)),
    });
    if (!c) throw naoEncontrado("CNAE");
    return c;
  };

  app.get("/cnaes", async (req) =>
    db.query.empresaCnae.findMany({
      where: (t, { eq }) => eq(t.empresaId, req.empresaId),
      orderBy: (t, { asc }) => asc(t.codigo),
    }),
  );
  app.post("/cnaes", async (req, reply) => {
    const dados = validar(cnaeBase, req.body);
    const [c] = await db
      .insert(empresaCnae)
      .values({ ...dados, empresaId: req.empresaId })
      .returning();
    return reply.status(201).send(c);
  });
  app.put("/cnaes/:id", async (req) => {
    const atual = await cnaeDaEmpresa(req);
    const dados = validar(cnaeBase.partial().strict(), req.body);
    const [c] = await db.update(empresaCnae).set(dados).where(eq(empresaCnae.id, atual.id)).returning();
    return c!;
  });
  app.delete("/cnaes/:id", async (req, reply) => {
    const c = await cnaeDaEmpresa(req);
    await db.delete(empresaCnae).where(eq(empresaCnae.id, c.id));
    return reply.status(204).send();
  });

  app.get("/cnaes/:id/termos", async (req) => {
    const c = await cnaeDaEmpresa(req);
    return db.query.cnaeTermo.findMany({
      where: (t, { eq }) => eq(t.empresaCnaeId, c.id),
      orderBy: (t, { asc }) => [asc(t.tipo), asc(t.termo)],
    });
  });
  app.post("/cnaes/:id/termos", async (req, reply) => {
    const c = await cnaeDaEmpresa(req);
    const dados = validar(termoNovo, req.body);
    const termo = normalizar(dados.termo);
    if (!termo) validar(z.never(), "termo vazio");
    const [t] = await db
      .insert(cnaeTermo)
      .values({ empresaCnaeId: c.id, termo, tipo: dados.tipo })
      .onConflictDoUpdate({
        target: [cnaeTermo.empresaCnaeId, cnaeTermo.termo, cnaeTermo.tipo],
        set: { ativo: true },
      })
      .returning();
    return reply.status(201).send(t);
  });
  app.delete("/cnaes/:id/termos/:termoId", async (req, reply) => {
    const c = await cnaeDaEmpresa(req);
    const termoId = idParam(req, "termoId");
    const apagados = await db
      .delete(cnaeTermo)
      .where(and(eq(cnaeTermo.id, termoId), eq(cnaeTermo.empresaCnaeId, c.id)))
      .returning({ id: cnaeTermo.id });
    if (apagados.length === 0) throw naoEncontrado("Termo");
    return reply.status(204).send();
  });

  // Configuração ----------------------------------------------------------
  const lerConfig = async (empresaId: number) => {
    await db.insert(configuracao).values({ empresaId }).onConflictDoNothing();
    return (await db.query.configuracao.findFirst({ where: (t, { eq }) => eq(t.empresaId, empresaId) }))!;
  };
  app.get("/configuracao", (req) => lerConfig(req.empresaId));
  app.put("/configuracao", async (req) => {
    const dados = validar(configEdicao, req.body);
    await lerConfig(req.empresaId);
    if (Object.keys(dados).length === 0) return lerConfig(req.empresaId);
    const [c] = await db
      .update(configuracao)
      .set(dados)
      .where(eq(configuracao.empresaId, req.empresaId))
      .returning();
    return c!;
  });

  // Diários oficiais ------------------------------------------------------
  const diarioDaEmpresa = async (req: FastifyRequest) => {
    const d = await db.query.fonteDiario.findFirst({
      where: (t, { and, eq }) => and(eq(t.id, idParam(req)), eq(t.empresaId, req.empresaId)),
    });
    if (!d) throw naoEncontrado("Diário");
    return d;
  };
  app.get("/diarios", async (req) =>
    db.query.fonteDiario.findMany({
      where: (t, { eq }) => eq(t.empresaId, req.empresaId),
      orderBy: (t, { asc }) => asc(t.id),
    }),
  );
  app.post("/diarios", async (req, reply) => {
    const dados = validar(diarioBase, req.body);
    const [d] = await db
      .insert(fonteDiario)
      .values({ ...dados, empresaId: req.empresaId })
      .returning();
    return reply.status(201).send(d);
  });
  app.put("/diarios/:id", async (req) => {
    const atual = await diarioDaEmpresa(req);
    const dados = validar(diarioBase.partial().strict(), req.body);
    const [d] = await db.update(fonteDiario).set(dados).where(eq(fonteDiario.id, atual.id)).returning();
    return d!;
  });
  app.delete("/diarios/:id", async (req, reply) => {
    const d = await diarioDaEmpresa(req);
    await db.delete(fonteDiario).where(eq(fonteDiario.id, d.id));
    return reply.status(204).send();
  });
}
