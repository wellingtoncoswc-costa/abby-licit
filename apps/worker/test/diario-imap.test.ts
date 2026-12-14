import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { alerta, classificacao, configuracao, criarArmazemIa, edital, fonteDiario, ranking, semearExemplo, semearMunicipios, triagem, upsertEdital } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, criarColetorImap, registrarColetor, type SdkIa } from "@abby-licit/core";
import { lerFonte, type DepsDiario } from "../src/jobs/diario.js";
import { classificarEdital } from "../src/jobs/classificacao.js";
import { calcularEdital } from "../src/jobs/ranking.js";
import { limparCachePerfis, triarEdital } from "../src/jobs/triagem.js";
import licitacoesFixture from "../../../packages/core/test/__fixtures__/imap/licitacoes.json" with { type: "json" };
import diretasFixture from "../../../packages/core/test/__fixtures__/imap/contratacao-direta.json" with { type: "json" };

const AGORA = new Date("2026-12-14T12:00:00Z"); // segunda-feira
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status });

const credenciamento = {
  numeroLicitacao: "06/2026",
  numeroProcesso: "PROC06/2026",
  dataLicitacao: "2026-12-22T09:00:00",
  objeto: "OBJETO FICTÍCIO: CREDENCIAMENTO DE EMPRESAS PARA MANUTENÇÃO DE COMPUTADORES",
  tabela: 2,
  detalhes: "190001",
  modalidade: "Credenciamento",
  status: "Em Andamento",
  dat_ini_lic: "2026-12-12T08:00:00.000",
};

describe.skipIf(!process.env.DATABASE_URL_TESTE)("fonte em API (IMAP)", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let fonteId: number;
  let triagens: { editalId: number; hash: string }[];
  let respostas: { licitacoes: () => Response; diretas: () => Response };
  let deps: DepsDiario;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
    const fetchFalso = (async (url: string) => (url.includes("Licitacoes") ? respostas.licitacoes() : respostas.diretas())) as unknown as typeof fetch;
    registrarColetor(criarColetorImap({ fetch: fetchFalso, esperar: async () => {} }));
  });
  afterAll(async () => base?.apagar());

  beforeEach(async () => {
    limparCachePerfis();
    for (const t of [ranking, classificacao, triagem, alerta]) await base.db.delete(t);
    await base.db.delete(edital);
    const [f] = await base.db.select().from(fonteDiario).where(eq(fonteDiario.empresaId, empresaId));
    fonteId = f!.id;
    await base.db.update(fonteDiario).set({ falhasSeguidas: 0, ultimaEdicaoEm: null }).where(eq(fonteDiario.id, fonteId));
    triagens = [];
    respostas = { licitacoes: () => json(licitacoesFixture), diretas: () => json(diretasFixture) };
    deps = {
      db: base.db,
      ia: null, // fonte em API não usa IA
      modelo: "claude-haiku-5-5",
      armazenamento: { put: async () => {}, get: async () => new Uint8Array() },
      enfileirarTriagem: async (i) => void triagens.push(...i),
      agora: () => AGORA,
    };
  });

  it("o seed cadastra Itabela com o formato e o código do órgão", async () => {
    const [f] = await base.db.select().from(fonteDiario).where(eq(fonteDiario.id, fonteId));
    expect(f).toMatchObject({ formato: "imap-transparencia", codigoOrgao: "1686", municipioIbge: 2914653, url: "https://transparencia.itabela.ba.gov.br" });
  });

  it("grava um edital por licitação e dispensa em andamento, sem IA, e enfileira a triagem", async () => {
    const r = await lerFonte(deps, fonteId);
    expect(r).toMatchObject({ avisos: 6, vinculados: 0, edicoes: 0 });
    const editais = await base.db.select().from(edital);
    expect(editais).toHaveLength(6);
    expect(triagens).toHaveLength(6);
    const praca = editais.find((e) => e.chaveFonte === "imap-transparencia-1686-licitacao-174183")!;
    expect(praca).toMatchObject({ fonte: "diario", modalidade: 4, numeroProcesso: "007/2026", municipioIbge: 2914653, uf: "BA", valorEstimado: null, sigiloso: false });
    expect(praca.dataEncerramento?.toISOString()).toBe("2026-12-20T12:00:00.000Z");
    expect(praca.linkPortal).toBe("https://transparencia.itabela.ba.gov.br/editais-licitacoes");
    const [f] = await base.db.select().from(fonteDiario).where(eq(fonteDiario.id, fonteId));
    expect(f?.ultimaEdicaoEm?.toISOString()).toBe(AGORA.toISOString());
    expect(f?.falhasSeguidas).toBe(0);
  });

  it("a rodada seguinte não duplica nem enfileira de novo", async () => {
    await lerFonte(deps, fonteId);
    triagens.length = 0;
    expect(await lerFonte(deps, fonteId)).toMatchObject({ avisos: 0 });
    expect(await base.db.select().from(edital)).toHaveLength(6);
    expect(triagens).toHaveLength(0);
  });

  it("licitação nova no portal vira edital na rodada seguinte", async () => {
    await lerFonte(deps, fonteId);
    triagens.length = 0;
    respostas.licitacoes = () => json([...licitacoesFixture, credenciamento]);
    expect(await lerFonte(deps, fonteId)).toMatchObject({ avisos: 1 });
    expect(triagens).toHaveLength(1);
  });

  it("o que já está no PNCP (mesmo processo) é vinculado e não vai para a triagem", async () => {
    const { edital: e, orgao } = contratacaoParaEdital({
      numeroControlePNCP: "16234429000183-1-000010/2026",
      orgaoEntidade: { cnpj: "16234429000183", razaoSocial: "MUNICIPIO DE ITABELA", esferaId: "M" },
      unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
      modalidadeId: 7,
      processo: "PPSRP10/2026",
      objetoCompra: "Registro de preços para materiais gráficos",
    });
    const pncp = await upsertEdital(base.db, e, { ...orgao, tipo: "prefeitura", municipioIbge: e.municipioIbge, uf: e.uf });
    const r = await lerFonte(deps, fonteId);
    expect(r).toMatchObject({ avisos: 6, vinculados: 1 });
    const [vinculado] = await base.db.select().from(edital).where(eq(edital.chaveFonte, "imap-transparencia-1686-licitacao-173726"));
    expect(vinculado?.vinculadoA).toBe(pncp.id);
    expect(triagens).toHaveLength(5);
  });

  it("credenciamento de manutenção de computadores passa pela triagem e chega ao ranking no mesmo dia", async () => {
    respostas.licitacoes = () => json([credenciamento]);
    respostas.diretas = () => json([]);
    await lerFonte(deps, fonteId);
    const [e] = await base.db.select().from(edital);
    const t = await triarEdital(
      { db: base.db, cliente: { listarItens: async () => ({ itens: [], invalidos: [] }) }, enfileirarClassificacao: async () => {}, agora: () => AGORA },
      e!.id,
    );
    expect(t.passaram).toBe(1);
    const sdk: SdkIa = {
      messages: {
        create: async () => ({
          content: [{ type: "text", text: JSON.stringify({ cnaes: [{ codigo: "9511-8/00", encaixe: "alto" }], tipo: "servico", lote_misto: false, motivo: "Manutenção de computadores." }) }],
          stop_reason: "end_turn",
          usage: { input_tokens: 500, output_tokens: 80 },
        }),
        batches: {} as SdkIa["messages"]["batches"],
      },
    };
    await classificarEdital({ db: base.db, ia: { sdk, armazem: criarArmazemIa(base.db) }, modelo: "claude-haiku-5-5", enfileirarRanking: async () => {}, adiar: async () => {}, agora: () => AGORA }, { editalId: e!.id, empresaId });
    await calcularEdital({ db: base.db, enfileirarFicha: async () => {}, enfileirarAlerta: async () => {}, agora: () => AGORA }, { editalId: e!.id, empresaId });
    const [linha] = await base.db.select().from(ranking).where(eq(ranking.editalId, e!.id));
    expect(linha?.eliminado).toBe(false);
    expect(Number(linha?.nota)).toBeGreaterThan(0);
  });

  it("API fora do ar conta falha, alerta no limite e não gera alerta de silêncio", async () => {
    respostas.licitacoes = () => json({}, 500);
    for (let i = 0; i < 3; i++) expect((await lerFonte(deps, fonteId))?.falhou).toMatch(/3 tentativas/);
    const alertas = await base.db.select().from(alerta);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]?.payload).toMatchObject({ fonteId, motivo: "falhas" });
    respostas.licitacoes = () => json(licitacoesFixture);
    await base.db.update(fonteDiario).set({ ultimaEdicaoEm: new Date("2026-11-20T12:00:00Z") }).where(eq(fonteDiario.id, fonteId));
    await lerFonte(deps, fonteId);
    expect((await base.db.select().from(alerta)).filter((a) => (a.payload as { motivo?: string }).motivo === "sem-edicao")).toHaveLength(0);
  });

  it("fonte sem o código do órgão falha com mensagem clara", async () => {
    await base.db.update(fonteDiario).set({ codigoOrgao: null }).where(eq(fonteDiario.id, fonteId));
    expect((await lerFonte(deps, fonteId))?.falhou).toMatch(/código do órgão/);
    await base.db.update(fonteDiario).set({ codigoOrgao: "1686" }).where(eq(fonteDiario.id, fonteId));
  });

  it("fonte desativada não é lida", async () => {
    await base.db.update(configuracao).set({ usarLote: false }).where(eq(configuracao.empresaId, empresaId));
    await base.db.update(fonteDiario).set({ ativo: false }).where(eq(fonteDiario.id, fonteId));
    expect(await lerFonte(deps, fonteId)).toBeNull();
    await base.db.update(fonteDiario).set({ ativo: true }).where(eq(fonteDiario.id, fonteId));
  });
});
