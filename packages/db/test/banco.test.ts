import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  configuracao,
  edital,
  empresa,
  obterConfiguracao,
  ranking,
  salvarRanking,
  triagem,
  upsertEdital,
  upsertItens,
  type EditalNovo,
} from "../src/index.js";
import { criarBaseDeTeste } from "./banco.js";

// Precisa do Postgres do compose; sem DATABASE_URL_TESTE os testes são pulados.
describe.skipIf(!process.env.DATABASE_URL_TESTE)("banco", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  beforeAll(async () => {
    base = await criarBaseDeTeste();
  });
  afterAll(async () => {
    await base?.apagar();
  });

  const novo = (extra: Partial<EditalNovo> = {}): EditalNovo => ({
    fonte: "pncp",
    chaveFonte: "123/2026/1",
    objeto: "Manutenção de computadores",
    hashConteudo: "h1",
    ...extra,
  });

  it("upsert: novo, igual e alterado", async () => {
    const { db } = base;
    const a = await upsertEdital(db, novo());
    expect(a.resultado).toBe("novo");
    const b = await upsertEdital(db, novo());
    expect(b).toEqual({ id: a.id, resultado: "igual" });
    const c = await upsertEdital(db, novo({ hashConteudo: "h2", objeto: "Manutenção de impressoras" }));
    expect(c).toEqual({ id: a.id, resultado: "atualizado" });
    const [linha] = await db.select().from(edital).where(eq(edital.id, a.id));
    expect(linha?.objeto).toBe("Manutenção de impressoras");
  });

  it("órgão: grava pelo CNPJ, liga o edital e preenche edital antigo sem órgão", async () => {
    const { db } = base;
    const o = { cnpj: "99999999000199", razaoSocial: "CAMARA DE TESTE", esfera: "M" as const, tipo: "camara" as const };
    const { id } = await upsertEdital(db, novo({ chaveFonte: "orgao/1" }));
    await upsertEdital(db, novo({ chaveFonte: "orgao/1" }), o); // hash igual: só liga o órgão
    await upsertEdital(db, novo({ chaveFonte: "orgao/2" }), { ...o, razaoSocial: "CAMARA DE TESTE II" });
    const [linha] = await db.select().from(edital).where(eq(edital.id, id));
    const orgaos = await db.query.orgao.findMany({ where: (t, { eq }) => eq(t.cnpj, o.cnpj) });
    expect(orgaos).toHaveLength(1);
    expect(orgaos[0]).toMatchObject({ tipo: "camara", razaoSocial: "CAMARA DE TESTE II" });
    expect(linha?.orgaoId).toBe(orgaos[0]?.id);
  });

  it("itens: reenviar o mesmo número atualiza, não duplica", async () => {
    const { db } = base;
    const { id } = await upsertEdital(db, novo({ chaveFonte: "itens/1" }));
    await upsertItens(db, id, [{ numero: 1, descricao: "Notebook" }]);
    await upsertItens(db, id, [{ numero: 1, descricao: "Notebook i5" }]);
    const itens = await db.query.editalItem.findMany({ where: (t, { eq }) => eq(t.editalId, id) });
    expect(itens.map((i) => i.descricao)).toEqual(["Notebook i5"]);
  });

  it("triagem: chave única por edital e empresa; apagar a empresa leva as tabelas dela, não o edital", async () => {
    const { db } = base;
    const [emp] = await db
      .insert(empresa)
      .values({ razaoSocial: "Teste", porte: "ME" })
      .returning({ id: empresa.id });
    await db.insert(configuracao).values({ empresaId: emp!.id });
    const { id: editalId } = await upsertEdital(db, novo({ chaveFonte: "cascata/1" }));

    const t = { editalId, empresaId: emp!.id, passou: true };
    await db.insert(triagem).values(t);
    await expect(db.insert(triagem).values(t)).rejects.toThrow();

    await salvarRanking(db, { editalId, empresaId: emp!.id, nota: "80", criterios: {} });
    await salvarRanking(db, { editalId, empresaId: emp!.id, nota: "90", criterios: {} });
    const rks = await db.select().from(ranking).where(eq(ranking.editalId, editalId));
    expect(rks).toHaveLength(1);
    expect(rks[0]?.nota).toBe("90.00");

    const cfg = await obterConfiguracao(db, emp!.id);
    expect(cfg?.pesos.encaixe).toBe(30);

    await db.delete(empresa).where(eq(empresa.id, emp!.id));
    expect(await db.select().from(triagem)).toHaveLength(0);
    expect(await db.select().from(ranking)).toHaveLength(0);
    expect(await db.select().from(configuracao)).toHaveLength(0);
    expect(await db.query.edital.findFirst({ where: (e, { eq }) => eq(e.id, editalId) })).toBeDefined();
  });
});
