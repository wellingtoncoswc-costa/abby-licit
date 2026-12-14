import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  alerta,
  classificacao,
  criarArmazemIa,
  diarioEdicao,
  edital,
  fonteDiario,
  ranking,
  semearExemplo,
  semearMunicipios,
  triagem,
  upsertEdital,
} from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, registrarLeitor, type Edicao, type SdkIa } from "@abby-licit/core";
import { lerFonte, parseDinheiro, type DepsDiario } from "../src/jobs/diario.js";
import { limparCachePerfis, triarEdital } from "../src/jobs/triagem.js";
import { classificarEdital } from "../src/jobs/classificacao.js";
import { calcularEdital } from "../src/jobs/ranking.js";

const AGORA = new Date("2026-12-14T12:00:00Z"); // segunda-feira

const PDF = Buffer.from(
  `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 500 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 300>>stream
BT /F1 10 Tf 10 180 Td (PORTARIA N 10/2026) Tj 0 -14 Td (Nomeia servidor para o cargo de assessor.) Tj 0 -14 Td (AVISO DE LICITACAO) Tj 0 -14 Td (PREGAO ELETRONICO N 5/2026 - Processo 123/2026) Tj 0 -14 Td (Manutencao de computadores da prefeitura. Abertura 20/12/2026.) Tj 0 -14 Td (EXTRATO DE CONTRATO N 3/2026) Tj 0 -14 Td (Contratada empresa X valor total de dez mil reais.) Tj ET
endstream
endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R/Size 6>>
%%EOF`,
);

const AVISO = {
  nao_e_licitacao: false,
  orgao: "Prefeitura Municipal de Itabela",
  modalidade: "pregao",
  numero_processo: "123/2026",
  objeto: "Manutenção de computadores e notebooks da prefeitura",
  valor: "R$ 45.000,00",
  data_abertura: "2026-12-20T09:00:00-03:00",
  onde_obter_edital: "www.itabela.ba.gov.br",
};
const CLASSIFICACAO = { cnaes: [{ codigo: "9511-8/00", encaixe: "alto" }], tipo: "servico", lote_misto: false, motivo: "Manutenção de computadores." };

const resp = (obj: unknown) => ({
  content: [{ type: "text", text: JSON.stringify(obj) }],
  stop_reason: "end_turn",
  usage: { input_tokens: 800, output_tokens: 100 },
});

describe("valor do aviso", () => {
  it("lê dinheiro em reais ou devolve nulo", () => {
    expect(parseDinheiro("R$ 45.000,00")).toBe("45000.00");
    expect(parseDinheiro("valor sigiloso")).toBeNull();
    expect(parseDinheiro(null)).toBeNull();
  });
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("diários", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let fonteId: number;
  let enviados: number;
  let triagens: { editalId: number; hash: string }[];
  let edicoes: Edicao[];
  let erroLeitor: Error | null;
  let deps: DepsDiario;
  let sdk: SdkIa;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
    registrarLeitor({
      formato: "falso",
      listarEdicoes: async () => {
        if (erroLeitor) throw erroLeitor;
        return edicoes;
      },
      baixar: async () => new Uint8Array(PDF),
    });
  });
  afterAll(async () => base?.apagar());

  beforeEach(async () => {
    limparCachePerfis();
    for (const t of [ranking, classificacao, triagem, diarioEdicao, alerta, fonteDiario]) await base.db.delete(t);
    await base.db.delete(edital);
    const [f] = await base.db
      .insert(fonteDiario)
      .values({ empresaId, municipioIbge: 2914653, url: "https://diario.exemplo/itabela", formato: "falso" })
      .returning({ id: fonteDiario.id });
    fonteId = f!.id;
    enviados = 0;
    triagens = [];
    edicoes = [{ data: "2026-12-14", numero: "123", url: "https://diario.exemplo/itabela/123.pdf" }];
    erroLeitor = null;
    sdk = {
      messages: {
        create: async (p) => {
          enviados++;
          return resp(JSON.stringify(p).includes("diário oficial municipal") ? AVISO : CLASSIFICACAO);
        },
        batches: {} as SdkIa["messages"]["batches"],
      },
    };
    deps = {
      db: base.db,
      ia: { sdk, armazem: criarArmazemIa(base.db) },
      modelo: "claude-haiku-5-5",
      armazenamento: { put: async () => {}, get: async () => new Uint8Array() },
      enfileirarTriagem: async (i) => void triagens.push(...i),
      agora: () => AGORA,
    };
  });

  it("do leitor ao ranking: só o aviso vai para a IA e o edital do diário aparece no ranking", async () => {
    const r = await lerFonte(deps, fonteId);
    expect(r).toMatchObject({ edicoes: 1, avisos: 1, vinculados: 0 });
    expect(enviados).toBe(1); // a portaria e o extrato não chegam à IA
    const [e] = await base.db.select().from(edital);
    expect(e).toMatchObject({ fonte: "diario", modalidade: 6, valorEstimado: "45000.00", numeroProcesso: "123/2026" });
    expect(triagens).toEqual([{ editalId: e!.id, hash: e!.hashConteudo }]);

    const t = await triarEdital(
      { db: base.db, cliente: { listarItens: async () => ({ itens: [], invalidos: [] }) }, enfileirarClassificacao: async () => {}, agora: () => AGORA },
      e!.id,
    );
    const [tr] = await base.db.select().from(triagem);
    expect(tr?.motivoDescarte).toBeNull();
    expect(t.passaram).toBe(1);
    await classificarEdital(
      { db: base.db, ia: deps.ia!, modelo: "claude-haiku-5-5", enfileirarRanking: async () => {}, adiar: async () => {}, agora: () => AGORA },
      { editalId: e!.id, empresaId },
    );
    await calcularEdital({ db: base.db, enfileirarFicha: async () => {}, enfileirarAlerta: async () => {}, agora: () => AGORA }, { editalId: e!.id, empresaId });
    const [linha] = await base.db.select().from(ranking).where(eq(ranking.editalId, e!.id));
    expect(linha?.eliminado).toBe(false);
    expect(Number(linha?.nota)).toBeGreaterThan(0);
    const [ed] = await base.db.select().from(diarioEdicao);
    expect(ed?.processadaEm).not.toBeNull();
  });

  it("edição já lida não é lida de novo", async () => {
    await lerFonte(deps, fonteId);
    expect(await lerFonte(deps, fonteId)).toMatchObject({ edicoes: 0 });
    expect(enviados).toBe(1);
  });

  it("aviso que já está no PNCP é vinculado e não vai para a triagem", async () => {
    const { edital: e, orgao } = contratacaoParaEdital({
      numeroControlePNCP: "11111111000191-1-000009/2026",
      orgaoEntidade: { cnpj: "11111111000191", razaoSocial: "MUNICIPIO DE ITABELA", esferaId: "M" },
      unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
      modalidadeId: 6,
      processo: "0123/2026",
      objetoCompra: "Manutenção de computadores",
    });
    const pncp = await upsertEdital(base.db, e, { ...orgao, tipo: "prefeitura", municipioIbge: e.municipioIbge, uf: e.uf });
    const r = await lerFonte(deps, fonteId);
    expect(r).toMatchObject({ avisos: 1, vinculados: 1 });
    expect(triagens).toHaveLength(0);
    const [d] = await base.db.select().from(edital).where(eq(edital.fonte, "diario"));
    expect(d?.vinculadoA).toBe(pncp.id);
  });

  it("três falhas seguidas geram um alerta de sistema, uma vez só", async () => {
    erroLeitor = new Error("site fora do ar");
    for (let i = 0; i < 4; i++) await lerFonte(deps, fonteId);
    const [f] = await base.db.select().from(fonteDiario);
    expect(f?.falhasSeguidas).toBe(4);
    const alertas = await base.db.select().from(alerta);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ tipo: "sistema", empresaId });
    expect(alertas[0]?.payload).toMatchObject({ fonteId, motivo: "falhas" });
  });

  it("uma leitura boa zera as falhas", async () => {
    erroLeitor = new Error("fora do ar");
    await lerFonte(deps, fonteId);
    erroLeitor = null;
    await lerFonte(deps, fonteId);
    const [f] = await base.db.select().from(fonteDiario);
    expect(f?.falhasSeguidas).toBe(0);
  });

  it("dias úteis sem edição nova geram alerta", async () => {
    edicoes = [];
    await base.db.update(fonteDiario).set({ ultimaEdicaoEm: new Date("2026-12-04T12:00:00Z") }).where(eq(fonteDiario.id, fonteId)); // 6 dias úteis atrás
    await lerFonte(deps, fonteId);
    const [a] = await base.db.select().from(alerta);
    expect(a?.payload).toMatchObject({ fonteId, motivo: "sem-edicao" });
  });
});
