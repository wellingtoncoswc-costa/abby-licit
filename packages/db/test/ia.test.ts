import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { configuracao, criarArmazemIa, empresa, alerta } from "../src/index.js";
import { criarBaseDeTeste } from "./banco.js";

describe.skipIf(!process.env.DATABASE_URL_TESTE)("armazém de IA", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  beforeAll(async () => {
    base = await criarBaseDeTeste();
    const [e] = await base.db.insert(empresa).values({ razaoSocial: "T", porte: "ME" }).returning({ id: empresa.id });
    empresaId = e!.id;
    await base.db.insert(configuracao).values({ empresaId, tetoCustoIaDia: "1.00" });
  });
  afterAll(async () => base?.apagar());

  const uso = { entrada: 10, saida: 5, cacheLido: 0, cacheCriado: 0 };

  it("soma o gasto do dia e lê o teto", async () => {
    const a = criarArmazemIa(base.db);
    expect(Number(await a.gastoDoDia(empresaId))).toBe(0);
    await a.registrar({ empresaId, finalidade: "classificacao", modelo: "m", uso, custoUsd: "0.250000", duracaoMs: 5, sucesso: true });
    await a.registrar({ empresaId, finalidade: "classificacao", modelo: "m", uso, custoUsd: "0.500000", duracaoMs: 5, sucesso: false, erro: "x" });
    expect(Number(await a.gastoDoDia(empresaId))).toBeCloseTo(0.75);
    expect(Number(await a.tetoDoDia(empresaId))).toBe(1);
  });

  it("alerta de sistema só uma vez por chave", async () => {
    const a = criarArmazemIa(base.db);
    await a.alertarUmaVez(empresaId, "teto-ia-80-2026-12-13", "80%");
    await a.alertarUmaVez(empresaId, "teto-ia-80-2026-12-13", "80%");
    await a.alertarUmaVez(empresaId, "teto-ia-100-2026-12-13", "100%");
    expect(await base.db.select().from(alerta)).toHaveLength(2);
  });
});
