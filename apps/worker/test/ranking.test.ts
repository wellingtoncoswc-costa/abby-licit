import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { classificacao, configuracao, ranking, salvarClassificacao, semearExemplo, semearMunicipios, upsertEdital } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, type Contratacao } from "@abby-licit/core";
import { calcularEdital, recalcularDesatualizados, type DepsRanking, type JobEdital } from "../src/jobs/ranking.js";

const AGORA = new Date("2026-12-14T12:00:00Z");

const contratacao = (n: number, extra: Partial<Contratacao> = {}): Contratacao => ({
  numeroControlePNCP: `22222222000191-1-${String(n).padStart(6, "0")}/2026`,
  orgaoEntidade: { cnpj: "22222222000191", razaoSocial: "MUNICIPIO FICTICIO", esferaId: "M" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
  modalidadeId: 6,
  objetoCompra: `Aquisição de notebooks lote ${n}`,
  valorTotalEstimado: 50000,
  dataEncerramentoProposta: "2026-12-30T10:00:00",
  ...extra,
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("job de ranking", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let fichas: JobEdital[];
  let alertas: JobEdital[];
  let deps: DepsRanking;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
  });
  afterAll(async () => base?.apagar());

  beforeEach(async () => {
    await base.db.delete(ranking);
    await base.db.delete(classificacao);
    fichas = [];
    alertas = [];
    deps = {
      db: base.db,
      enfileirarFicha: async (j) => void fichas.push(j),
      enfileirarAlerta: async (j) => void alertas.push(j),
      agora: () => AGORA,
    };
  });

  const gravar = async (c: Contratacao, encaixe: "alto" | "medio" | "baixo" | null = "alto") => {
    const { edital, orgao } = contratacaoParaEdital(c);
    const { id } = await upsertEdital(base.db, edital, { ...orgao, tipo: "prefeitura", municipioIbge: edital.municipioIbge, uf: edital.uf });
    await salvarClassificacao(base.db, {
      editalId: id,
      empresaId,
      hashEntrada: "h",
      cnaes: encaixe ? [{ codigo: "4751-2/01", encaixe }] : [],
      tipo: "equipamento",
      loteMisto: false,
    });
    return id;
  };

  it("grava a nota com seis critérios e pede a ficha quando passa do corte", async () => {
    const editalId = await gravar(contratacao(1));
    const r = await calcularEdital(deps, { editalId, empresaId });
    const [linha] = await base.db.select().from(ranking);
    expect(Number(linha?.nota)).toBe(r?.nota);
    expect(Object.keys(linha!.criterios)).toHaveLength(6);
    expect(r!.nota).toBeGreaterThanOrEqual(60);
    expect(fichas).toEqual([{ editalId, empresaId }]);
  });

  it("sem classificação não grava nada", async () => {
    expect(await calcularEdital(deps, { editalId: 999_999, empresaId })).toBeNull();
    expect(await base.db.select().from(ranking)).toHaveLength(0);
  });

  it("eliminado vai com motivo e não pede ficha nem alerta", async () => {
    const editalId = await gravar(contratacao(2, { dataEncerramentoProposta: "2026-12-10T10:00:00" }));
    await calcularEdital(deps, { editalId, empresaId });
    const [linha] = await base.db.select().from(ranking);
    expect(linha).toMatchObject({ eliminado: true, motivoEliminacao: "prazo encerrado" });
    expect(Number(linha?.nota)).toBe(0);
    expect(fichas).toHaveLength(0);
    expect(alertas).toHaveLength(0);
  });

  it("dispensa aberta com encaixe pede alerta imediato", async () => {
    const editalId = await gravar(contratacao(3, { modalidadeId: 8 }), "medio");
    await calcularEdital(deps, { editalId, empresaId });
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ editalId, empresaId });
  });

  it("mudar os pesos faz recalcular só o que ficou desatualizado", async () => {
    const editalId = await gravar(contratacao(4));
    const antes = await calcularEdital(deps, { editalId, empresaId });
    expect(await recalcularDesatualizados(deps)).toEqual({ recalculados: 0 });
    await base.db
      .update(configuracao)
      .set({ pesos: { encaixe: 100, me_epp: 0, distancia: 0, valor: 0, prazo: 0, documentos: 0 } })
      .where(eq(configuracao.empresaId, empresaId));
    expect(await recalcularDesatualizados(deps)).toEqual({ recalculados: 1 });
    const [linha] = await base.db.select().from(ranking);
    expect(Number(linha?.nota)).toBe(100);
    expect(Number(linha?.nota)).not.toBe(antes?.nota);
  });
});
