import { describe, expect, it } from "vitest";
import { filtrarPorTermos, naRegiao, normalizar, passaNoFiltro } from "../spike/termos.js";
import { objetoGenerico, resumir, valorSigiloso, deduplicar, mediaPorDiaUtil } from "../spike/analise.js";
import { FIXTURE } from "../packages/core/test/__fixtures__/contratacoes.js";

const obj = (objetoCompra: string) => ({ objetoCompra, informacaoComplementar: null });

describe("normalizar", () => {
  it("tira acento e caixa", () => {
    expect(normalizar("Manutenção  de COMPUTADORES")).toBe("manutencao de computadores");
  });
});

describe("filtrarPorTermos", () => {
  it("casa termo com acento e plural", () => {
    expect(filtrarPorTermos(obj("Aquisição de impressoras laser")).cnaes).toContain("4751-2/01");
    expect(filtrarPorTermos(obj("Serviço de manutenção de computadores")).cnaes).toContain("9511-8/00");
  });

  it("não casa pedaço de palavra", () => {
    // "monitoramento" não é "monitor"
    expect(filtrarPorTermos(obj("Monitoramento ambiental de rios")).cnaes).toEqual([]);
  });

  it("termo de excluir derruba o CNAE", () => {
    expect(filtrarPorTermos(obj("Aquisição de monitor cardíaco")).cnaes).not.toContain("4751-2/01");
  });

  it("um objeto pode casar com mais de um CNAE", () => {
    const r = filtrarPorTermos(obj("Aquisição de notebooks com manutenção de computadores por 12 meses"));
    expect(r.cnaes).toEqual(expect.arrayContaining(["9511-8/00", "4751-2/01"]));
  });

  it("serviço sobre equipamento não conta como compra de equipamento", () => {
    expect(filtrarPorTermos(obj("Locação de impressoras com manutenção")).cnaes).toEqual(["6209-1/00"]);
    expect(filtrarPorTermos(obj("Recarga de toner")).cnaes).toEqual(["9511-8/00"]);
    expect(filtrarPorTermos(obj("Fornecimento de toner")).cnaes).toEqual(["4751-2/01"]);
  });
});

describe("região e passagem", () => {
  it("reconhece município da região com ou sem acento", () => {
    expect(naRegiao({ unidadeOrgao: { ufSigla: "BA", municipioNome: "EUNAPOLIS" } })).toBe(true);
    expect(naRegiao({ unidadeOrgao: { ufSigla: "MG", municipioNome: "Eunápolis" } })).toBe(false);
  });

  it("serviço presencial fora da região não passa; equipamento passa em qualquer lugar", () => {
    const uberaba = FIXTURE.find((c) => c.unidadeOrgao?.municipioNome === "Uberaba")!;
    const recife = FIXTURE.find((c) => c.unidadeOrgao?.municipioNome === "Recife")!;
    expect(passaNoFiltro(uberaba)).toMatchObject({ passou: false, presencialForaDaRegiao: true });
    expect(passaNoFiltro(recife)).toMatchObject({ passou: true, equipamento: true });
  });
});

describe("analise", () => {
  it("objeto genérico e valor sigiloso", () => {
    expect(objetoGenerico("Aquisição de material permanente")).toBe(true);
    expect(objetoGenerico("Aquisição de computadores para as escolas")).toBe(false);
    const sig = FIXTURE.find((c) => c.valorTotalEstimado === 0)!;
    expect(valorSigiloso(sig)).toBe(true);
    expect(valorSigiloso(FIXTURE[0]!)).toBe(false);
  });

  it("resume a fixture", () => {
    const { resumo, passaram } = resumir(FIXTURE);
    expect(resumo.total).toBe(12);
    expect(resumo.filtro.passaram).toBe(6);
    expect(passaram).toHaveLength(6);
    expect(resumo.filtro.equipamento).toBe(3);
    expect(resumo.filtro.servicoRemoto).toBe(1);
    expect(resumo.filtro.servicoRegional).toBe(2);
    expect(resumo.filtro.presencialForaDaRegiao).toBe(1);
    expect(resumo.sigilosos).toBe(1);
    expect(resumo.genericos).toBe(1);
    expect(resumo.porDia).toEqual({ "2026-12-07": 5, "2026-12-08": 6, "2026-12-12": 1 });
    expect(resumo.porEsfera).toEqual({ Municipal: 10, Estadual: 1, Federal: 1 });
    expect(resumo.porModalidade["8 Dispensa"]).toBe(3);
    // Sábado fica fora da média por dia útil.
    expect(mediaPorDiaUtil(resumo, resumo.porDia)).toBe(5.5);
  });

  it("deduplica pela chave do PNCP", () => {
    expect(deduplicar([...FIXTURE, FIXTURE[0]!])).toHaveLength(FIXTURE.length);
  });
});
