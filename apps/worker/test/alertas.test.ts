import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { alerta, configuracao, edital, feedback, ranking, salvarRanking, semearExemplo, semearMunicipios, upsertEdital } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, type Contratacao } from "@abby-licit/core";
import { alertaImediato, avisosDePrazo, avisosDoSistema, resumoDiario, type DepsAlertas } from "../src/jobs/alertas.js";
import { tratarMensagem } from "../src/jobs/comandos.js";

const DIA = 86_400_000;
const AGORA = new Date("2026-12-14T12:00:00Z");
const CHAT = "555001";

const contratacao = (n: number, extra: Partial<Contratacao> = {}): Contratacao => ({
  numeroControlePNCP: `44444444000191-1-${String(n).padStart(6, "0")}/2026`,
  orgaoEntidade: { cnpj: "44444444000191", razaoSocial: "MUNICIPIO FICTICIO", esferaId: "M" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
  modalidadeId: 6,
  objetoCompra: `Manutenção de computadores lote ${n}`,
  valorTotalEstimado: 45000,
  dataEncerramentoProposta: "2027-01-10T10:00:00",
  ...extra,
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("alertas pelo Telegram", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let enviadas: { chat_id: string; text: string }[];
  let falhaEnvio: boolean;
  let deps: DepsAlertas;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
  });
  afterAll(async () => base?.apagar());

  beforeEach(async () => {
    for (const t of [alerta, feedback, ranking]) await base.db.delete(t);
    await base.db.delete(edital);
    await base.db.update(configuracao).set({ telegramChatId: CHAT, corteFicha: 60, limiteAlertaImediato: 80 }).where(eq(configuracao.empresaId, empresaId));
    enviadas = [];
    falhaEnvio = false;
    const fetchFalso = (async (_url: string, init: RequestInit) => {
      if (falhaEnvio) return new Response(JSON.stringify({ ok: false, description: "Forbidden" }), { status: 403 });
      enviadas.push(JSON.parse(init.body as string));
      return new Response(JSON.stringify({ ok: true, result: { message_id: enviadas.length } }));
    }) as unknown as typeof fetch;
    deps = { db: base.db, telegram: { token: "t", fetch: fetchFalso, esperar: async () => {} }, agora: () => AGORA };
  });

  /** Edital com linha de ranking já calculada. */
  const criar = async (n: number, nota: number, c: Partial<Contratacao> = {}) => {
    const { edital: e, orgao } = contratacaoParaEdital(contratacao(n, c));
    const { id } = await upsertEdital(base.db, e, { ...orgao, tipo: "prefeitura", municipioIbge: e.municipioIbge, uf: e.uf });
    await salvarRanking(base.db, {
      editalId: id,
      empresaId,
      nota: nota.toFixed(2),
      criterios: { encaixe: { nota: 1, motivo: "encaixe alto no CNAE 9511-8/00" }, prazo: { nota: 1, motivo: "20 dias úteis até o encerramento" } },
      eliminado: false,
    });
    return id;
  };

  it("alerta imediato sai uma vez só por edital e tipo", async () => {
    const id = await criar(1, 90);
    expect(await alertaImediato(deps, { editalId: id, empresaId })).toBe("enviado");
    expect(await alertaImediato(deps, { editalId: id, empresaId })).toBe("repetido");
    expect(enviadas).toHaveLength(1);
    expect(enviadas[0]).toMatchObject({ chat_id: CHAT, parse_mode: "HTML" });
    expect(enviadas[0]!.text).toContain("<b>abby licit</b> · edital com nota alta");
    const [a] = await base.db.select().from(alerta);
    expect(a).toMatchObject({ tipo: "imediato", situacao: "enviado", editais: [id] });
  });

  it("dispensa vira alerta do tipo dispensa", async () => {
    const id = await criar(2, 50, { modalidadeId: 8 });
    expect(await alertaImediato(deps, { editalId: id, empresaId })).toBe("enviado");
    expect(enviadas[0]!.text).toContain("⚡ dispensa nova");
    expect((await base.db.select().from(alerta))[0]?.tipo).toBe("dispensa");
  });

  it("sem chat configurado nada é enviado", async () => {
    await base.db.update(configuracao).set({ telegramChatId: null }).where(eq(configuracao.empresaId, empresaId));
    const id = await criar(3, 95);
    expect(await alertaImediato(deps, { editalId: id, empresaId })).toBe("sem-destino");
    expect(enviadas).toHaveLength(0);
  });

  it("falha do Telegram fica registrada e sobe o erro para tentar de novo", async () => {
    const id = await criar(4, 95);
    falhaEnvio = true;
    await expect(alertaImediato(deps, { editalId: id, empresaId })).rejects.toThrow(/Forbidden/);
    const [a] = await base.db.select().from(alerta);
    expect(a).toMatchObject({ situacao: "falhou" });
    expect(a?.erro).toContain("Forbidden");
    falhaEnvio = false;
    expect(await alertaImediato(deps, { editalId: id, empresaId })).toBe("enviado"); // falha não bloqueia o reenvio
  });

  it("o resumo traz os melhores acima do corte, numerados, e não repete edital", async () => {
    const [a, b] = [await criar(10, 70), await criar(11, 88)];
    await criar(12, 40); // abaixo do corte
    expect(await resumoDiario(deps, empresaId)).toBe("enviado");
    const t = enviadas[0]!.text;
    expect(t).toMatch(/resumo de 14\/12/);
    expect(t.indexOf("<b>88</b>")).toBeLessThan(t.indexOf("<b>70</b>"));
    expect(t).not.toContain("<b>40</b>");
    expect((await base.db.select().from(alerta))[0]?.editais).toEqual([b, a]);
    expect(await resumoDiario(deps, empresaId)).toBe("sem-dados"); // nada novo
    expect(enviadas).toHaveLength(1);
  });

  it("comandos: detalhes, descartar e serve usam o número do último resumo", async () => {
    const [a, b] = [await criar(20, 70), await criar(21, 88)];
    expect(await tratarMensagem(deps, CHAT, "detalhes 1")).toBe("Ainda não enviei nenhum resumo.");
    await resumoDiario(deps, empresaId); // 1 = edital b (88), 2 = edital a (70)
    expect(await tratarMensagem(deps, CHAT, "detalhes 1")).toContain("• encaixe alto no CNAE 9511-8/00");
    expect(await tratarMensagem(deps, CHAT, "/descartar 2")).toBe("✅ Edital 2 descartado.");
    expect(await tratarMensagem(deps, CHAT, "serve 1")).toMatch(/^✅ Edital 1 marcado/);
    const fb = await base.db.select().from(feedback);
    expect(fb.map((f) => [f.editalId, f.valor]).sort()).toEqual([[a, "descartado"], [b, "serve"]].sort());
  });

  it("número que não existe responde com ajuda; conversa solta e chat estranho não respondem", async () => {
    await criar(30, 90);
    await resumoDiario(deps, empresaId);
    expect(await tratarMensagem(deps, CHAT, "descartar 9")).toMatch(/Não achei o edital 9.*detalhes N/s);
    expect(await tratarMensagem(deps, CHAT, "serve")).toMatch(/Não achei o edital no último/);
    expect(await tratarMensagem(deps, CHAT, "bom dia")).toBeNull();
    expect(await tratarMensagem(deps, "999", "descartar 1")).toBeNull();
    expect(await base.db.select().from(feedback)).toHaveLength(0);
  });

  it("/start de um chat ainda não configurado devolve o id do chat", async () => {
    expect(await tratarMensagem(deps, "999", "/start")).toContain("<code>999</code>");
  });

  it("editais marcados 'serve' avisam 3 dias e 1 dia antes, uma vez cada", async () => {
    const real = { ...deps, agora: () => new Date() };
    const id = await criar(40, 90, { dataEncerramentoProposta: new Date(Date.now() + 2.5 * DIA).toISOString() });
    expect(await avisosDePrazo(real)).toEqual({ enviados: 0 }); // não marcado
    await base.db.insert(feedback).values({ editalId: id, empresaId, valor: "serve" });
    expect(await avisosDePrazo(real)).toEqual({ enviados: 1 });
    expect(await avisosDePrazo(real)).toEqual({ enviados: 0 });
    expect(enviadas[0]!.text).toContain("📅 encerra em 3 dias");
    await base.db.update(edital).set({ dataEncerramento: new Date(Date.now() + 0.5 * DIA) }).where(eq(edital.id, id));
    expect(await avisosDePrazo(real)).toEqual({ enviados: 1 });
    expect(enviadas[1]!.text).toContain("encerra em 1 dia");
  });

  it("aviso do sistema pendente é enviado e marcado", async () => {
    await base.db.insert(alerta).values({ empresaId, tipo: "sistema", payload: { mensagem: "O diário <X> falhou 3 vezes." } });
    expect(await avisosDoSistema(deps)).toEqual({ enviados: 1 });
    expect(enviadas[0]!.text).toContain("⚠️ aviso do sistema");
    expect(enviadas[0]!.text).toContain("&lt;X&gt;");
    expect(await avisosDoSistema(deps)).toEqual({ enviados: 0 });
  });
});
