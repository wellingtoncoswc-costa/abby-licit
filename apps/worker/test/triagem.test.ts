import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { semearExemplo, semearMunicipios, edital, editalItem, triagem } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, type Contratacao } from "@abby-licit/core";
import { upsertEdital } from "@abby-licit/db";
import { limparCachePerfis, triarEdital, type DepsTriagem } from "../src/jobs/triagem.js";

const AGORA = new Date("2026-12-13T12:00:00Z");

const contratacao = (n: number, objeto: string, extra: Partial<Contratacao> = {}): Contratacao => ({
  numeroControlePNCP: `11111111000191-1-${String(n).padStart(6, "0")}/2026`,
  anoCompra: 2026,
  sequencialCompra: n,
  orgaoEntidade: { cnpj: "11111111000191", razaoSocial: "MUNICIPIO FICTICIO", esferaId: "M" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
  modalidadeId: 8,
  objetoCompra: objeto,
  valorTotalEstimado: 1000,
  dataEncerramentoProposta: "2026-12-20T10:00:00",
  ...extra,
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("triagem", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let enfileirados: { editalId: number; empresaId: number; hash: string }[];
  let itensBuscados: number;
  let deps: DepsTriagem;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
  });
  afterAll(async () => base?.apagar());
  beforeEach(async () => {
    limparCachePerfis();
    enfileirados = [];
    itensBuscados = 0;
    await base.db.delete(triagem);
    deps = {
      db: base.db,
      cliente: {
        listarItens: async () => {
          itensBuscados++;
          return { itens: [{ numeroItem: 1, descricao: "Notebook 15 polegadas" }], invalidos: [] };
        },
      },
      enfileirarClassificacao: async (i) => void enfileirados.push(...i),
      agora: () => AGORA,
    };
  });

  const gravar = async (c: Contratacao) => {
    const { edital: e, orgao } = contratacaoParaEdital(c);
    return (await upsertEdital(base.db, e, { ...orgao, tipo: "prefeitura", municipioIbge: e.municipioIbge, uf: e.uf })).id;
  };

  it("quem passa vai para a classificação; quem não passa fica com o motivo", async () => {
    const bom = await gravar(contratacao(1, "Aquisição de impressoras laser"));
    const ruim = await gravar(contratacao(2, "Aquisição de cadeiras de escritório"));
    expect(await triarEdital(deps, bom)).toMatchObject({ passaram: 1 });
    expect(await triarEdital(deps, ruim)).toMatchObject({ passaram: 0, descartados: 1 });
    expect(enfileirados).toEqual([{ editalId: bom, empresaId, hash: expect.any(String) }]);
    const linhas = await base.db.select().from(triagem);
    expect(linhas.find((l) => l.editalId === bom)).toMatchObject({ passou: true, cnaesPorTermo: ["4751-2/01"] });
    expect(linhas.find((l) => l.editalId === ruim)).toMatchObject({ passou: false, motivoDescarte: expect.any(String) });
  });

  it("objeto genérico busca os itens uma vez, grava e filtra por eles", async () => {
    const id = await gravar(contratacao(3, "Aquisição de material permanente"));
    expect(await triarEdital(deps, id)).toMatchObject({ passaram: 1 });
    await triarEdital(deps, id);
    expect(itensBuscados).toBe(1);
    expect(await base.db.select().from(editalItem)).toHaveLength(1);
  });

  it("edital inexistente não quebra", async () => {
    expect(await triarEdital(deps, 999999)).toMatchObject({ passaram: 0 });
    expect(await base.db.select().from(edital)).toBeDefined();
  });
});
