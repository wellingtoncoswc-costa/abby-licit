import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { count } from "drizzle-orm";
import { cnaeTermo, empresa, empresaCnae, municipio, semearExemplo, semearMunicipios } from "../src/index.js";
import { criarBaseDeTeste } from "./banco.js";

describe.skipIf(!process.env.DATABASE_URL_TESTE)("seeds", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  beforeAll(async () => {
    base = await criarBaseDeTeste();
  });
  afterAll(async () => {
    await base?.apagar();
  });

  it("rodar duas vezes não duplica nada", async () => {
    const { db } = base;
    const total = async (t: typeof municipio | typeof empresa | typeof empresaCnae | typeof cnaeTermo) =>
      (await db.select({ n: count() }).from(t))[0]!.n;

    await semearMunicipios(db);
    await semearExemplo(db);
    const antes = [await total(municipio), await total(empresa), await total(empresaCnae), await total(cnaeTermo)];
    await semearMunicipios(db);
    await semearExemplo(db);
    const depois = [await total(municipio), await total(empresa), await total(empresaCnae), await total(cnaeTermo)];

    expect(depois).toEqual(antes);
    expect(antes[0]).toBe(5571);
    expect(antes.slice(1, 3)).toEqual([1, 5]);
    const itabela = await db.query.municipio.findFirst({ where: (t, { eq }) => eq(t.codigoIbge, 2914653) });
    expect(itabela).toMatchObject({ nome: "Itabela", uf: "BA" });
  });
});
