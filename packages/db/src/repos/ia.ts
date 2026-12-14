import { and, eq, sql } from "drizzle-orm";
import type { ArmazemIa } from "@abby-licit/core";
import type { Db } from "../cliente.js";
import { alerta, chamadaIa, configuracao } from "../schema/index.js";

/** Implementa o que o cliente de IA precisa do banco. `fuso` define onde o dia começa. */
export function criarArmazemIa(db: Db, fuso = "America/Bahia"): ArmazemIa {
  return {
    async registrar(c) {
      const [r] = await db
        .insert(chamadaIa)
        .values({
          empresaId: c.empresaId,
          finalidade: c.finalidade,
          modelo: c.modelo,
          tokensEntrada: c.uso.entrada + c.uso.cacheCriado,
          tokensSaida: c.uso.saida,
          tokensCache: c.uso.cacheLido,
          custoUsd: c.custoUsd,
          duracaoMs: c.duracaoMs,
          sucesso: c.sucesso,
          erro: c.erro ?? null,
        })
        .returning({ id: chamadaIa.id });
      return r!.id;
    },

    async gastoDoDia(empresaId) {
      const [r] = await db
        .select({ total: sql<string>`coalesce(sum(${chamadaIa.custoUsd}), 0)::text` })
        .from(chamadaIa)
        .where(
          and(
            eq(chamadaIa.empresaId, empresaId),
            sql`${chamadaIa.criadoEm} >= date_trunc('day', now() at time zone ${fuso}) at time zone ${fuso}`,
          ),
        );
      return r!.total;
    },

    async tetoDoDia(empresaId) {
      const [r] = await db.select({ teto: configuracao.tetoCustoIaDia }).from(configuracao).where(eq(configuracao.empresaId, empresaId));
      return r?.teto ?? "0";
    },

    async alertarUmaVez(empresaId, chave, mensagem) {
      const ja = await db.query.alerta.findFirst({
        where: (t, { and, eq, sql }) => and(eq(t.empresaId, empresaId), eq(t.tipo, "sistema"), sql`${t.payload}->>'chave' = ${chave}`),
      });
      if (!ja) await db.insert(alerta).values({ empresaId, tipo: "sistema", payload: { chave, mensagem } });
    },
  };
}
