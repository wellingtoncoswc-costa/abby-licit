import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { CandidatoPncp } from "@abby-licit/core";
import type { Db } from "../cliente.js";
import { alerta, configuracao, diarioEdicao, edital, fonteDiario, municipio, orgao } from "../schema/index.js";

export type FonteDiario = typeof fonteDiario.$inferSelect;
export type EdicaoNova = typeof diarioEdicao.$inferInsert;

export const fontesAtivas = (db: Db) => db.select().from(fonteDiario).where(eq(fonteDiario.ativo, true)).orderBy(fonteDiario.id);

/** A fonte com o município (nome e UF) e os limites de vigilância da empresa dona. */
export async function fonteComContexto(db: Db, fonteId: number) {
  const [l] = await db
    .select({ f: fonteDiario, cidade: municipio.nome, uf: municipio.uf, falhasMax: configuracao.diarioFalhasMax, diasSemEdicao: configuracao.diarioDiasSemEdicao })
    .from(fonteDiario)
    .leftJoin(municipio, eq(municipio.codigoIbge, fonteDiario.municipioIbge))
    .leftJoin(configuracao, eq(configuracao.empresaId, fonteDiario.empresaId))
    .where(eq(fonteDiario.id, fonteId));
  return l ? { ...l, falhasMax: l.falhasMax ?? 3, diasSemEdicao: l.diasSemEdicao ?? 5 } : null;
}

export async function edicaoExiste(db: Db, fonteId: number, url: string) {
  const e = await db.query.diarioEdicao.findFirst({ columns: { id: true }, where: and(eq(diarioEdicao.fonteDiarioId, fonteId), eq(diarioEdicao.url, url)) });
  return e !== undefined;
}

export async function salvarEdicao(db: Db, e: EdicaoNova) {
  const [r] = await db.insert(diarioEdicao).values(e).returning({ id: diarioEdicao.id });
  return r!.id;
}

export const marcarEdicaoProcessada = (db: Db, id: number) => db.update(diarioEdicao).set({ processadaEm: new Date() }).where(eq(diarioEdicao.id, id));

export async function atualizarFonte(db: Db, id: number, p: Partial<Pick<FonteDiario, "ultimaEdicaoEm" | "ultimaLeituraEm" | "falhasSeguidas">>) {
  await db.update(fonteDiario).set(p).where(eq(fonteDiario.id, id));
}

/** Editais do PNCP do mesmo município, dos últimos 120 dias: os candidatos a par de um aviso do diário. */
export async function candidatosPncp(db: Db, municipioIbge: number): Promise<CandidatoPncp[]> {
  return db
    .select({ id: edital.id, orgao: orgao.razaoSocial, numeroProcesso: edital.numeroProcesso, objeto: edital.objeto, dataAbertura: edital.dataAbertura })
    .from(edital)
    .leftJoin(orgao, eq(orgao.id, edital.orgaoId))
    .where(and(eq(edital.fonte, "pncp"), eq(edital.municipioIbge, municipioIbge), gt(edital.criadoEm, sql`now() - interval '120 days'`)))
    .orderBy(desc(edital.id));
}

export const vincularEdital = (db: Db, editalId: number, paiId: number) => db.update(edital).set({ vinculadoA: paiId }).where(eq(edital.id, editalId));

/** Alerta de sistema da fonte; não repete o mesmo motivo para a mesma fonte em 24 h. Devolve se criou. */
export async function alertarFonte(db: Db, empresaId: number, fonteId: number, motivo: "falhas" | "sem-edicao", mensagem: string) {
  const [repetido] = await db
    .select({ id: alerta.id })
    .from(alerta)
    .where(
      and(
        eq(alerta.empresaId, empresaId),
        eq(alerta.tipo, "sistema"),
        sql`${alerta.payload}->>'fonteId' = ${String(fonteId)}`,
        sql`${alerta.payload}->>'motivo' = ${motivo}`,
        gt(alerta.criadoEm, sql`now() - interval '24 hours'`),
      ),
    )
    .limit(1);
  if (repetido) return false;
  await db.insert(alerta).values({ empresaId, tipo: "sistema", payload: { fonteId, motivo, mensagem } });
  return true;
}
