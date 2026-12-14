import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { classificacao, configuracao, criarArmazemIa, loteIa, semearExemplo, semearMunicipios, upsertEdital } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, ErroIa, type Contratacao, type SdkIa } from "@abby-licit/core";
import { classificarEdital, diasUteisAte, ehUrgente, msAteMeiaNoite, recolherLotes, type DepsClassificacao } from "../src/jobs/classificacao.js";

const AGORA = new Date("2026-12-14T12:00:00Z"); // segunda-feira

const contratacao = (n: number, extra: Partial<Contratacao> = {}): Contratacao => ({
  numeroControlePNCP: `11111111000191-1-${String(n).padStart(6, "0")}/2026`,
  orgaoEntidade: { cnpj: "11111111000191", razaoSocial: "MUNICIPIO FICTICIO", esferaId: "M" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
  modalidadeId: 6,
  objetoCompra: `Aquisição de notebooks lote ${n}`,
  valorTotalEstimado: 50000,
  dataEncerramentoProposta: "2026-12-30T10:00:00", // longe: não urgente
  ...extra,
});

const resp = (obj: unknown) => ({
  content: [{ type: "text", text: JSON.stringify(obj) }],
  stop_reason: "end_turn",
  usage: { input_tokens: 1000, output_tokens: 100 },
});
const BOA = { cnaes: [{ codigo: "4751-2/01", encaixe: "alto" }], tipo: "equipamento", lote_misto: false, motivo: "Compra de notebooks." };

describe("urgência e calendário", () => {
  it("dias úteis ignoram sábado e domingo", () => {
    expect(diasUteisAte(new Date("2026-12-11T12:00:00Z"), new Date("2026-12-14T12:00:00Z"))).toBe(1); // sex → seg
    expect(diasUteisAte(AGORA, new Date("2026-12-17T12:00:00Z"))).toBe(3);
    expect(diasUteisAte(AGORA, new Date("2026-12-10T12:00:00Z"))).toBe(0);
  });
  it("dispensa e prazo curto são urgentes; o resto não", () => {
    expect(ehUrgente(8, null, AGORA)).toBe(true);
    expect(ehUrgente(6, new Date("2026-12-17T12:00:00Z"), AGORA)).toBe(true);
    expect(ehUrgente(6, new Date("2026-12-18T12:00:00Z"), AGORA)).toBe(false);
    expect(ehUrgente(6, null, AGORA)).toBe(false);
  });
  it("adia até 00:01 de Bahia", () => {
    // 12:00 UTC = 09:00 em Bahia → faltam 15 h e 1 min
    expect(msAteMeiaNoite(AGORA)).toBe(15 * 3_600_000 + 60_000);
  });
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("classificação", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let enviados: Record<string, unknown>[];
  let ranking: { editalId: number; empresaId: number }[];
  let adiados: { atrasoMs: number; prioridade: number }[];
  let respostaAtual: unknown;
  let loteTerminado: boolean;
  let deps: DepsClassificacao;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
  });
  afterAll(async () => base?.apagar());

  beforeEach(async () => {
    await base.db.delete(classificacao);
    await base.db.delete(loteIa);
    await base.db.update(configuracao).set({ usarLote: false, tetoCustoIaDia: "5.00" }).where(eq(configuracao.empresaId, empresaId));
    enviados = [];
    ranking = [];
    adiados = [];
    respostaAtual = BOA;
    loteTerminado = true;
    const sdk: SdkIa = {
      messages: {
        create: async (p) => {
          enviados.push(p);
          return resp(respostaAtual);
        },
        batches: {
          create: async () => ({ id: `lote-${enviados.length}` }),
          retrieve: async () => ({ processing_status: loteTerminado ? "ended" : "in_progress" }),
          results: async () =>
            (async function* () {
              yield { custom_id: "x", result: { type: "succeeded", message: resp(respostaAtual) } };
            })(),
        },
      },
    };
    deps = {
      db: base.db,
      ia: { sdk, armazem: criarArmazemIa(base.db) },
      modelo: "claude-haiku-5-5",
      enfileirarRanking: async (i) => void ranking.push(...i),
      adiar: async (_d, atrasoMs, prioridade) => void adiados.push({ atrasoMs, prioridade }),
      agora: () => AGORA,
    };
  });

  const gravar = async (c: Contratacao) => {
    const { edital, orgao } = contratacaoParaEdital(c);
    return (await upsertEdital(base.db, edital, { ...orgao, tipo: "prefeitura", municipioIbge: edital.municipioIbge, uf: edital.uf })).id;
  };

  it("chama a IA, grava a classificação e enfileira o ranking", async () => {
    const id = await gravar(contratacao(1, { modalidadeId: 8 }));
    expect(await classificarEdital(deps, { editalId: id, empresaId })).toBe("classificada");
    expect(enviados).toHaveLength(1);
    const [c] = await base.db.select().from(classificacao);
    expect(c).toMatchObject({ editalId: id, tipo: "equipamento", loteMisto: false, motivo: "Compra de notebooks.", modelo: "claude-haiku-5-5" });
    expect(c?.cnaes).toEqual([{ codigo: "4751-2/01", encaixe: "alto" }]);
    expect(ranking).toEqual([{ editalId: id, empresaId }]);
  });

  it("mesma entrada reaproveita pelo hash, sem nova chamada", async () => {
    const id = await gravar(contratacao(2));
    await classificarEdital(deps, { editalId: id, empresaId });
    expect(await classificarEdital(deps, { editalId: id, empresaId })).toBe("reaproveitada");
    expect(enviados).toHaveLength(1);
    expect(ranking).toHaveLength(2);
    // objeto novo muda o hash e chama de novo
    await upsertEdital(base.db, { ...contratacaoParaEdital(contratacao(2, { objetoCompra: "Aquisição de impressoras" })).edital, hashConteudo: "novo" });
    expect(await classificarEdital(deps, { editalId: id, empresaId })).toBe("classificada");
    expect(enviados).toHaveLength(2);
  });

  it("com usar_lote ligado, dispensa vai direto e o resto vai em lote", async () => {
    await base.db.update(configuracao).set({ usarLote: true }).where(eq(configuracao.empresaId, empresaId));
    const dispensa = await gravar(contratacao(3, { modalidadeId: 8 }));
    const pregao = await gravar(contratacao(4));
    expect(await classificarEdital(deps, { editalId: dispensa, empresaId })).toBe("classificada");
    expect(await classificarEdital(deps, { editalId: pregao, empresaId })).toBe("em-lote");
    expect(enviados).toHaveLength(1); // só a dispensa usou messages.create
    expect(await base.db.select().from(loteIa)).toHaveLength(1);
  });

  it("recolherLotes grava o resultado do lote pronto e só lê uma vez", async () => {
    await base.db.update(configuracao).set({ usarLote: true }).where(eq(configuracao.empresaId, empresaId));
    const id = await gravar(contratacao(5));
    await classificarEdital(deps, { editalId: id, empresaId });
    loteTerminado = false;
    expect(await recolherLotes(deps)).toEqual({ lidos: 0 });
    loteTerminado = true;
    expect(await recolherLotes(deps)).toEqual({ lidos: 1 });
    expect(await recolherLotes(deps)).toEqual({ lidos: 0 });
    expect(await base.db.select().from(classificacao)).toHaveLength(1);
    expect(ranking).toEqual([{ editalId: id, empresaId }]);
  });

  it("teto atingido adia para depois da meia-noite, com prioridade pelo encerramento", async () => {
    await base.db.update(configuracao).set({ tetoCustoIaDia: "0.00" }).where(eq(configuracao.empresaId, empresaId));
    const id = await gravar(contratacao(6, { modalidadeId: 8, dataEncerramentoProposta: "2026-12-15T12:00:00" }));
    expect(await classificarEdital(deps, { editalId: id, empresaId })).toBe("adiado");
    expect(enviados).toHaveLength(0);
    expect(adiados).toEqual([{ atrasoMs: msAteMeiaNoite(AGORA), prioridade: 27 }]); // 15:00 UTC do dia 15 − 12:00 UTC do dia 14
    expect(await base.db.select().from(classificacao)).toHaveLength(0);
  });

  it("CNAE que a empresa não tem é rejeitado e nada é gravado", async () => {
    respostaAtual = { ...BOA, cnaes: [{ codigo: "0000-0/00", encaixe: "alto" }] };
    const id = await gravar(contratacao(7, { modalidadeId: 8 }));
    await expect(classificarEdital(deps, { editalId: id, empresaId })).rejects.toBeInstanceOf(ErroIa);
    expect(await base.db.select().from(classificacao)).toHaveLength(0);
    expect(ranking).toEqual([]);
  });
});
