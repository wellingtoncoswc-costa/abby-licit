import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { semearMunicipios, configuracao, edital, empresa, execucaoColeta } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import type { Contratacao, ResultadoColeta } from "@abby-licit/core";
import { coletarPropostas, coletarPublicadas, type ClienteColeta, type DepsColeta } from "../src/jobs/coleta.js";
import { processarPropostas } from "../src/processadores.js";

const D = (s: string) => new Date(`${s}T00:00:00Z`);

function contratacao(n: number, extra: Partial<Contratacao> = {}): Contratacao {
  return {
    numeroControlePNCP: `11111111000191-1-${String(n).padStart(6, "0")}/2026`,
    orgaoEntidade: { cnpj: "11111111000191", razaoSocial: "ÓRGÃO FICTÍCIO", esferaId: "M" },
    unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
    modalidadeId: 8,
    objetoCompra: `Manutenção de computadores ${n}`,
    valorTotalEstimado: 1000,
    dataPublicacaoPncp: "2026-12-12T10:00:00",
    dataEncerramentoProposta: "2026-12-20T10:00:00",
    ...extra,
  };
}

const resultado = (registros: Contratacao[], extra: Partial<ResultadoColeta> = {}): ResultadoColeta => ({
  registros,
  invalidos: [],
  paginasLidas: 1,
  totalRegistrosInformado: registros.length,
  falhas: [],
  novasTentativas: 0,
  duracaoMs: 1,
  tamanhoPaginaUsado: 500,
  ...extra,
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("coleta", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let registros: Contratacao[];
  let extra: Partial<ResultadoColeta>;
  let consultas: { tipo: string; modalidade: number }[];
  let triagem: { editalId: number; hash: string }[];
  let deps: DepsColeta;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
  });
  afterAll(async () => {
    await base?.apagar();
  });
  beforeEach(async () => {
    await base.db.delete(edital);
    await base.db.delete(execucaoColeta);
    registros = [];
    extra = {};
    consultas = [];
    triagem = [];
    const cliente: ClienteColeta = {
      publicadas: async (_de, _ate, modalidade) => {
        consultas.push({ tipo: "publicadas", modalidade });
        return resultado(registros.filter((r) => r.modalidadeId === modalidade), extra);
      },
      propostasAbertas: async (_ate, modalidade) => {
        consultas.push({ tipo: "propostas", modalidade });
        return resultado(registros.filter((r) => r.modalidadeId === modalidade), extra);
      },
    };
    deps = { db: base.db, cliente, enfileirarTriagem: async (i) => void triagem.push(...i) };
  });

  const publicadas = (modalidades = [8]) => coletarPublicadas(deps, { de: D("2026-12-12"), ate: D("2026-12-13"), modalidades });

  it("grava novos, ignora iguais e reenfileira alterados", async () => {
    registros = [contratacao(1), contratacao(2)];
    expect(await publicadas()).toMatchObject({ novos: 2, atualizados: 0, iguais: 0 });
    expect(triagem).toHaveLength(2);

    triagem = [];
    expect(await publicadas()).toMatchObject({ novos: 0, atualizados: 0, iguais: 2 });
    expect(triagem).toEqual([]);

    registros = [contratacao(1, { dataEncerramentoProposta: "2026-12-25T10:00:00" }), contratacao(2)];
    expect(await publicadas()).toMatchObject({ novos: 0, atualizados: 1, iguais: 1 });
    expect(triagem).toHaveLength(1);
    expect(await base.db.select().from(edital)).toHaveLength(2);
  });

  it("rodar a mesma janela duas vezes não duplica editais e registra uma execução por rodada", async () => {
    registros = [contratacao(1)];
    await publicadas();
    await publicadas();
    expect(await base.db.select().from(edital)).toHaveLength(1);
    const exec = await base.db.select().from(execucaoColeta);
    expect(exec).toHaveLength(2);
    expect(exec[0]).toMatchObject({ fonte: "pncp", tipoJob: "publicadas", novos: 1, atualizados: 0, sucesso: true });
    expect(exec[0]?.parametros).toMatchObject({ de: "20261212", ate: "20261213" });
  });

  it("falha de página e registro inválido ficam em execucao_coleta.falhas", async () => {
    registros = [contratacao(1)];
    extra = {
      falhas: [{ url: "https://pncp/x?pagina=2", status: 500, erro: "HTTP 500", tentativas: 3 }],
      invalidos: [{ pagina: 1, indice: 4, erro: "numeroControlePNCP: Required" }],
    };
    const r = await publicadas();
    expect(r).toMatchObject({ novos: 1, falhas: 1, invalidos: 1, sucesso: true });
    const [exec] = await base.db.select().from(execucaoColeta);
    expect(exec?.falhas).toMatchObject({
      paginas: [{ status: 500, tentativas: 3 }],
      totalInvalidos: 1,
      invalidos: [{ indice: 4 }],
    });
  });

  it("sem nenhuma página lida a execução é marcada como falha", async () => {
    extra = { paginasLidas: 0, falhas: [{ url: "u", status: 503, erro: "fora", tentativas: 5 }] };
    expect(await publicadas()).toMatchObject({ sucesso: false, novos: 0 });
    const [exec] = await base.db.select().from(execucaoColeta);
    expect(exec?.sucesso).toBe(false);
  });

  it("município que não está na tabela vira nulo em vez de derrubar o edital", async () => {
    registros = [contratacao(1, { unidadeOrgao: { ufSigla: "BA", codigoIbge: "9999999" } })];
    expect(await publicadas()).toMatchObject({ novos: 1, falhas: 0 });
    const [e] = await base.db.select().from(edital);
    expect(e).toMatchObject({ municipioIbge: null, uf: "BA" });
  });

  it("consulta uma modalidade de cada vez, na ordem pedida", async () => {
    await publicadas([4, 6, 8]);
    expect(consultas.map((c) => c.modalidade)).toEqual([4, 6, 8]);
  });

  it("propostas: marca como aberta o que veio, inclusive o que já estava gravado igual", async () => {
    registros = [contratacao(1), contratacao(2)];
    await publicadas();
    expect((await base.db.select().from(edital))[0]?.propostaAbertaEm).toBeNull();

    registros = [contratacao(1)];
    triagem = [];
    const r = await coletarPropostas(deps, { ate: D("2026-12-13"), modalidades: [8] });
    expect(r).toMatchObject({ novos: 0, iguais: 1 });
    expect(triagem).toEqual([]);
    const linhas = await base.db.select().from(edital).orderBy(edital.id);
    expect(linhas[0]?.propostaAbertaEm).toBeInstanceOf(Date);
    expect(linhas[1]?.propostaAbertaEm).toBeNull();
    expect((await base.db.select().from(execucaoColeta).where(eq(execucaoColeta.tipoJob, "propostas")))).toHaveLength(1);
  });

  it("os grupos de propostas respeitam as modalidades da configuração", async () => {
    const [emp] = await base.db.insert(empresa).values({ razaoSocial: "T", porte: "ME" }).returning();
    await base.db.insert(configuracao).values({ empresaId: emp!.id, modalidades: [6, 8], intervaloDispensasMin: 10 });
    const agora = new Date("2026-12-13T15:00:00Z");
    await processarPropostas(deps, { grupo: "dispensas" }, "America/Bahia", agora);
    await processarPropostas(deps, { grupo: "outras" }, "America/Bahia", agora);
    expect(consultas).toEqual([
      { tipo: "propostas", modalidade: 8 },
      { tipo: "propostas", modalidade: 6 },
    ]);
    await base.db.delete(empresa).where(eq(empresa.id, emp!.id));
  });
});
