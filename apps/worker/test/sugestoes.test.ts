import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { classificacao, cnaeTermo, decidirSugestao, edital, empresaCnae, feedback, gravarSugestao, ranking, salvarClassificacao, salvarTriagem, semearExemplo, semearMunicipios, sugestaoTermo, triagem, upsertEdital } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, type Contratacao } from "@abby-licit/core";
import { gerarSugestoes } from "../src/jobs/sugestoes.js";

const contratacao = (n: number, objeto: string): Contratacao => ({
  numeroControlePNCP: `66666666000191-1-${String(n).padStart(6, "0")}/2026`,
  orgaoEntidade: { cnpj: "66666666000191", razaoSocial: "MUNICIPIO FICTICIO", esferaId: "M" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
  modalidadeId: 6,
  objetoCompra: objeto,
  valorTotalEstimado: 1000,
  dataEncerramentoProposta: "2027-02-10T10:00:00",
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("sugestões de termos", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let cnaeId: number;
  let n = 0;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
    cnaeId = (await base.db.select().from(empresaCnae).where(and(eq(empresaCnae.empresaId, empresaId), eq(empresaCnae.codigo, "9511-8/00"))))[0]!.id;
  });
  afterAll(async () => base?.apagar());
  beforeEach(async () => {
    for (const t of [feedback, ranking, classificacao, triagem, sugestaoTermo]) await base.db.delete(t);
    await base.db.delete(edital);
    await base.db.delete(cnaeTermo).where(eq(cnaeTermo.origem, "feedback"));
  });

  /** Edital classificado no CNAE 9511-8/00, com o feedback dado; `peloTermo` diz se o filtro por termos também o achou. */
  async function marcar(objeto: string, valor: "serve" | "nao_serve", peloTermo = true) {
    const { edital: e, orgao } = contratacaoParaEdital(contratacao(++n, objeto));
    const { id } = await upsertEdital(base.db, e, { ...orgao, tipo: "prefeitura", municipioIbge: e.municipioIbge, uf: e.uf });
    await salvarClassificacao(base.db, { editalId: id, empresaId, hashEntrada: "h", cnaes: [{ codigo: "9511-8/00", encaixe: "alto" }], tipo: "servico", loteMisto: false });
    await salvarTriagem(base.db, { editalId: id, empresaId, passou: true, cnaesPorTermo: peloTermo ? ["9511-8/00"] : [] });
    await base.db.insert(feedback).values({ editalId: id, empresaId, valor });
    return id;
  }
  const pendentes = () => base.db.select().from(sugestaoTermo);

  it("três 'não serve' com a mesma palavra viram sugestão de excluir, com as evidências", async () => {
    await marcar("Manutenção de ambulância tipo A", "nao_serve");
    await marcar("Reparo em ambulância do SAMU", "nao_serve");
    await gerarSugestoes(base.db);
    expect(await pendentes()).toHaveLength(0); // só dois ainda

    await marcar("Conserto de ambulância da secretaria de saúde", "nao_serve");
    await gerarSugestoes(base.db);
    expect(await pendentes()).toMatchObject([{ empresaCnaeId: cnaeId, termo: "ambulancia", tipo: "excluir", evidencias: 3, situacao: "pendente" }]);
  });

  it("rodar de novo atualiza as evidências sem duplicar", async () => {
    for (const o of ["Locação de ambulância", "Compra de ambulância", "Reparo da ambulância do SAMU"]) await marcar(o, "nao_serve");
    await gerarSugestoes(base.db);
    await marcar("Venda de ambulância usada", "nao_serve");
    await gerarSugestoes(base.db);
    const r = await pendentes();
    expect(r.filter((s) => s.termo === "ambulancia")).toMatchObject([{ evidencias: 4 }]);
  });

  it("aceitar cria o termo com origem 'feedback'; recusada nunca volta", async () => {
    for (const o of ["Troca de pneus", "Compra de pneus", "Venda de pneus"]) await marcar(o, "nao_serve");
    for (const o of ["Aluguel de ambulâncias", "Frota de ambulâncias", "Revisão em ambulâncias"]) await marcar(o, "nao_serve");
    await gerarSugestoes(base.db);
    const sug = await pendentes();
    const pneus = sug.find((s) => s.termo === "pneus")!;
    const amb = sug.find((s) => s.termo === "ambulancias")!;

    expect(await decidirSugestao(base.db, empresaId, pneus.id, true)).toBe(true);
    const [termo] = await base.db.select().from(cnaeTermo).where(and(eq(cnaeTermo.empresaCnaeId, cnaeId), eq(cnaeTermo.termo, "pneus")));
    expect(termo).toMatchObject({ tipo: "excluir", origem: "feedback", ativo: true });
    expect(await decidirSugestao(base.db, empresaId, pneus.id, true)).toBe(true); // repetir não duplica
    expect(await base.db.select().from(cnaeTermo).where(eq(cnaeTermo.termo, "pneus"))).toHaveLength(1);

    await decidirSugestao(base.db, empresaId, amb.id, false);
    await marcar("Pintura de ambulâncias", "nao_serve");
    await gerarSugestoes(base.db);
    const depois = await pendentes();
    expect(depois.find((s) => s.termo === "ambulancias")).toMatchObject({ situacao: "recusada", evidencias: 3 }); // não voltou a pendente nem mudou
    expect(depois.filter((s) => s.situacao === "pendente")).toHaveLength(0);
  });

  it("outra empresa não decide a sugestão", async () => {
    await gravarSugestao(base.db, { empresaCnaeId: cnaeId, termo: "teste", tipo: "excluir", evidencias: 3 });
    const [s] = await pendentes();
    expect(await decidirSugestao(base.db, empresaId + 999, s!.id, true)).toBe(false);
    expect((await pendentes())[0]?.situacao).toBe("pendente");
  });

  it("sugere incluir o que se repete nos 'serve' que só a IA ligou ao CNAE", async () => {
    for (const o of ["Suporte em help desk", "Serviço de help desk 24 horas", "Contratação de help desk"]) await marcar(o, "serve", false);
    await gerarSugestoes(base.db);
    expect((await pendentes()).find((s) => s.tipo === "incluir")).toMatchObject({ termo: "help desk", evidencias: 3 });
  });
});
