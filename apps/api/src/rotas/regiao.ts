import type { FastifyInstance } from "fastify";
import { and, eq, gte, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { municipiosNoRaio, normalizar } from "@abby-licit/core";
import { chamadaIa, municipio, type Db } from "@abby-licit/db";
import { validar } from "../erros.js";

const busca = z.object({ busca: z.string().default(""), limite: z.coerce.number().int().min(1).max(50).default(10) });
const regiao = z.object({
  municipio: z.coerce.number().int().optional(),
  raio: z.coerce.number().min(0).max(5000).optional(),
});

/** Início do dia e do mês no fuso America/Bahia, como instante. */
const inicio = (parte: "day" | "month") =>
  sql`(date_trunc(${sql.raw(`'${parte}'`)}, now() at time zone 'America/Bahia') at time zone 'America/Bahia')`;

export function rotasRegiao(app: FastifyInstance, db: Db) {
  // Busca por nome sem acento, como os termos: "eunapolis" acha "Eunápolis".
  app.get("/municipios", async (req) => {
    const { busca: q, limite } = validar(busca, req.query);
    const n = normalizar(q);
    if (n.length < 2) return [];
    return db
      .select({ codigoIbge: municipio.codigoIbge, nome: municipio.nome, uf: municipio.uf })
      .from(municipio)
      .where(sql`imutavel_unaccent(lower(${municipio.nome})) like ${`%${n}%`}`)
      .orderBy(municipio.nome)
      .limit(limite);
  });

  // Município base e quantos municípios ficam no raio; aceita ?municipio=&raio= para prévia sem salvar.
  app.get("/regiao", async (req) => {
    const q = validar(regiao, req.query);
    const emp = await db.query.empresa.findFirst({ where: (t, { eq }) => eq(t.id, req.empresaId) });
    const codigo = q.municipio ?? emp?.municipioBaseIbge ?? null;
    const raioKm = q.raio ?? emp?.raioKm ?? 0;
    const base = codigo
      ? await db.query.municipio.findFirst({ where: (t, { eq }) => eq(t.codigoIbge, codigo) })
      : undefined;
    if (!base) return { base: null, raioKm, quantidade: 0 };
    const todos = await db.select().from(municipio);
    const dentro = municipiosNoRaio(base, raioKm, todos);
    return {
      base: { codigoIbge: base.codigoIbge, nome: base.nome, uf: base.uf },
      raioKm,
      quantidade: dentro.length,
    };
  });

  // Gasto de IA em dólares, hoje e no mês (dia e mês de America/Bahia).
  app.get("/custo", async (req) => {
    const soma = async (desde: ReturnType<typeof inicio>) => {
      const [r] = await db
        .select({ total: sum(chamadaIa.custoUsd) })
        .from(chamadaIa)
        .where(and(eq(chamadaIa.empresaId, req.empresaId), gte(chamadaIa.criadoEm, desde)));
      return r?.total ?? "0";
    };
    return { hojeUsd: await soma(inicio("day")), mesUsd: await soma(inicio("month")) };
  });
}
