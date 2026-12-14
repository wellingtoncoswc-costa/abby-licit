import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { alerta, execucaoColeta, semearExemplo, semearMunicipios } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { verificarColeta } from "../src/jobs/monitoramento.js";

const HORA = 3_600_000;

describe.skipIf(!process.env.DATABASE_URL_TESTE)("monitoramento da coleta", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  const agora = new Date();
  const ha = (horas: number) => new Date(agora.getTime() - horas * HORA);

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
  });
  afterAll(async () => base?.apagar());
  beforeEach(async () => {
    await base.db.delete(alerta);
    await base.db.delete(execucaoColeta);
  });

  const coleta = (quando: Date, sucesso = true) => base.db.insert(execucaoColeta).values({ fonte: "pncp", tipoJob: "publicadas", sucesso, criadoEm: quando });
  const verificar = (inicio: Date) => verificarColeta({ db: base.db, inicio, agora: () => agora });

  it("coleta recente não alerta", async () => {
    await coleta(ha(1));
    expect(await verificar(ha(48))).toEqual({ alertas: 0 });
  });

  it("3 horas sem coleta bem-sucedida geram um alerta de sistema, uma vez por dia", async () => {
    await coleta(ha(5));
    expect(await verificar(ha(48))).toEqual({ alertas: 1 });
    expect(await verificar(ha(48))).toEqual({ alertas: 0 });
    const [a] = await base.db.select().from(alerta);
    expect(a).toMatchObject({ empresaId, tipo: "sistema", situacao: "pendente" });
    expect(a?.payload).toMatchObject({ chave: "coleta-parada" });
    expect((a?.payload as { mensagem: string }).mensagem).toMatch(/5 horas/);
  });

  it("coleta com falha não conta como sucesso", async () => {
    await coleta(ha(1), false);
    await coleta(ha(6));
    expect(await verificar(ha(48))).toEqual({ alertas: 1 });
  });

  it("implantação nova (worker recém-iniciado, nenhuma coleta ainda) não alerta antes de 3 horas", async () => {
    expect(await verificar(ha(0.5))).toEqual({ alertas: 0 });
    expect(await verificar(ha(4))).toEqual({ alertas: 1 });
  });
});
