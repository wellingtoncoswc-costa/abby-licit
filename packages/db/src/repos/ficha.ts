import { and, eq } from "drizzle-orm";
import type { Db } from "../cliente.js";
import { edital, editalArquivo, ficha, orgao } from "../schema/index.js";

export type ArquivoNovo = typeof editalArquivo.$inferInsert;

/** O que a ficha precisa do edital: resumo do portal e o registro bruto do PNCP (cnpj, ano e sequencial). */
export async function editalParaFicha(db: Db, editalId: number) {
  const [l] = await db
    .select({ id: edital.id, objeto: edital.objeto, bruto: edital.bruto, orgao: orgao.razaoSocial })
    .from(edital)
    .leftJoin(orgao, eq(orgao.id, edital.orgaoId))
    .where(eq(edital.id, editalId));
  return l ?? null;
}

export async function fichaExiste(db: Db, editalId: number) {
  const f = await db.query.ficha.findFirst({ columns: { id: true }, where: and(eq(ficha.editalId, editalId), eq(ficha.nivel, "resumida")) });
  return f !== undefined;
}

export const arquivosDoEdital = (db: Db, editalId: number) =>
  db.select().from(editalArquivo).where(eq(editalArquivo.editalId, editalId)).orderBy(editalArquivo.id);

export async function salvarArquivo(db: Db, a: ArquivoNovo) {
  await db.insert(editalArquivo).values(a);
}

export async function salvarFicha(db: Db, f: { editalId: number; dados: unknown; modelo: string }) {
  await db
    .insert(ficha)
    .values({ editalId: f.editalId, nivel: "resumida", dados: f.dados, modelo: f.modelo })
    .onConflictDoUpdate({ target: [ficha.editalId, ficha.nivel], set: { dados: f.dados, modelo: f.modelo, atualizadoEm: new Date() } });
}
