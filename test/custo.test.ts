import { describe, expect, it } from "vitest";
import { PRECOS, custoPorEdital, estimarTokens, projetar } from "../spike/custo.js";
import {
  concordancia,
  esquemaClassificacao,
  estimarTokensAmostra,
  montarEntrada,
  montarSistema,
  type ResultadoClassificacao,
} from "../spike/classificador.js";
import { FIXTURE } from "../packages/core/test/__fixtures__/contratacoes.js";

describe("custo", () => {
  it("calcula o custo por edital pelo preço por milhão", () => {
    // 1.000 de entrada e 100 de saída no modelo menor: 1000*0,10/1e6 + 100*0,50/1e6
    expect(custoPorEdital({ entrada: 1000, saida: 100, origem: "estimados", amostra: 1 }, PRECOS.menor)).toBeCloseTo(0.00015, 10);
  });

  it("projeta dia, mês e lote", () => {
    const p = projetar(2000, { entrada: 1000, saida: 100, origem: "estimados", amostra: 1 }, PRECOS.menor);
    expect(p.custoPorDia).toBeCloseTo(0.3, 10);
    expect(p.custoPorMes).toBeCloseTo(9, 10);
    expect(p.custoPorMesLote).toBeCloseTo(4.5, 10);
  });

  it("estima 1 token a cada 3 caracteres, arredondando para cima", () => {
    expect(estimarTokens("abcd")).toBe(2);
  });
});

describe("classificador", () => {
  it("o pedido leva os CNAEs e os dados do edital", () => {
    expect(montarSistema()).toContain("9511-8/00");
    const e = montarEntrada(FIXTURE[0]!);
    expect(e).toContain("Objeto: Aquisição de computadores");
    expect(e).toContain("Campinas/SP");
    expect(e).toContain("6 Pregão eletrônico");
  });

  it("valor zero aparece como não informado", () => {
    expect(montarEntrada(FIXTURE.find((c) => c.valorTotalEstimado === 0)!)).toContain("não informado");
  });

  it("estima tokens da amostra sem chamar a API", () => {
    const t = estimarTokensAmostra(FIXTURE.slice(0, 4));
    expect(t.origem).toBe("estimados");
    expect(t.amostra).toBe(4);
    expect(t.entrada).toBeGreaterThan(200);
  });

  it("o esquema aceita uma resposta válida e recusa CNAE de fora", () => {
    const s = esquemaClassificacao();
    expect(s.safeParse({ cnaes: [{ codigo: "9511-8/00", encaixe: "alto" }], tipo: "servico", lote_misto: false, motivo: "ok" }).success).toBe(true);
    expect(s.safeParse({ cnaes: [{ codigo: "0000-0/00", encaixe: "alto" }], tipo: "servico", lote_misto: false, motivo: "x" }).success).toBe(false);
  });

  it("mede a concordância entre os modelos ignorando encaixe baixo", () => {
    const r = (id: string, cnaes: { codigo: string; encaixe: "alto" | "medio" | "baixo" }[]): ResultadoClassificacao => ({
      numeroControlePNCP: id,
      objeto: id,
      modelo: "m",
      classificacao: { cnaes, tipo: "servico", lote_misto: false, motivo: "" },
      recusado: false,
      entrada: 1,
      saida: 1,
    });
    const menor = [r("a", [{ codigo: "9511-8/00", encaixe: "alto" }, { codigo: "6209-1/00", encaixe: "baixo" }]), r("b", [])];
    const maior = [r("a", [{ codigo: "9511-8/00", encaixe: "medio" }]), r("b", [{ codigo: "4751-2/01", encaixe: "alto" }])];
    const c = concordancia(menor, maior);
    expect(c.comparados).toBe(2);
    expect(c.iguais).toBe(1);
    expect(c.diferentes[0]).toMatchObject({ menor: "nenhum", maior: "4751-2/01" });
  });
});
