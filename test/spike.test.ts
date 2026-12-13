import { describe, expect, it } from "vitest";
import { amostrar, executarSpike, type OpcoesSpike } from "../spike/medir.js";
import { FIXTURE, fetchFalso } from "../packages/core/test/__fixtures__/contratacoes.js";

function opcoes(extra: Partial<OpcoesSpike> = {}): OpcoesSpike {
  const { fn } = fetchFalso();
  return {
    dias: 7,
    ate: new Date("2026-12-12T00:00:00Z"),
    modalidades: [4, 6, 8, 12],
    tamanhoPagina: 5,
    amostra: 300,
    classificar: false,
    comparar: 25,
    propostas: true,
    hoje: new Date("2026-12-13T00:00:00Z"),
    fetch: fn,
    dormir: async () => {},
    claude: null,
    ...extra,
  };
}

describe("executarSpike", () => {
  it("coleta, resume e gera o relatório sem a API do Claude", async () => {
    const r = await executarSpike(opcoes());
    expect(r.coleta.janela).toEqual({ inicio: "2026-12-06", fim: "2026-12-12", dias: 7 });
    expect(r.coleta.publicadas).toHaveLength(FIXTURE.length);
    expect(r.dados.resumo.filtro.passaram).toBe(6);
    expect(r.dados.propostas).toMatchObject({ total: 2, passaram: 1, naRegiao: 2, dispensasQuePassaram: 1 });
    expect(r.dados.tokens.origem).toBe("estimados");
    expect(r.dados.projecoes.map((p) => p.modelo.id)).toEqual(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]);
    expect(r.relatorio).toContain("## Volume por dia e modalidade");
    expect(r.relatorio).toContain("## Custo projetado da triagem");
    expect(r.relatorio).toContain("Sem credencial da API do Claude");
    expect(r.classificacoes).toEqual([]);
  });

  it("reaproveita uma coleta salva sem chamar o PNCP", async () => {
    const primeira = await executarSpike(opcoes());
    const { fn, chamadas } = fetchFalso();
    const r = await executarSpike(opcoes({ entrada: primeira.coleta, fetch: fn }));
    expect(chamadas).toHaveLength(0);
    expect(r.dados.resumo.total).toBe(FIXTURE.length);
  });

  it("projeta o mês pela média corrida e o dia pela média de dias úteis", async () => {
    const r = await executarSpike(opcoes());
    const haiku = r.dados.projecoes[0]!;
    // 6 passaram: 3 na segunda e 3 na terça; o sábado não teve nenhum.
    expect(haiku.editaisPorDia).toBe(3);
    // Média corrida: 6 editais em 7 dias de janela.
    expect(haiku.custoPorMes).toBeCloseTo(haiku.custoPorEdital * (6 / 7) * 30, 10);
  });
});

describe("amostrar", () => {
  it("é reproduzível e não repete", () => {
    const a = amostrar([1, 2, 3, 4, 5, 6, 7, 8], 5);
    expect(a).toEqual(amostrar([1, 2, 3, 4, 5, 6, 7, 8], 5));
    expect(new Set(a).size).toBe(5);
  });
});
