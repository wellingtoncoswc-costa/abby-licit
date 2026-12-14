import { describe, expect, it } from "vitest";
import { sugerirTermos } from "../src/filtro/sugerir.js";

const base = { naoServe: [], serve: [], servePelaIa: [], existentes: [] };

describe("sugestão de termos", () => {
  it("aparece depois de três 'não serve' com o mesmo termo, e não antes", () => {
    const dois = ["Aquisição de ambulância tipo A", "Manutenção de ambulância do SAMU"];
    expect(sugerirTermos({ ...base, naoServe: dois }).excluir).toEqual([]);
    const tres = [...dois, "Locação de ambulância para a secretaria de saúde"];
    expect(sugerirTermos({ ...base, naoServe: tres }).excluir).toEqual([{ termo: "ambulancia", evidencias: 3 }]);
  });

  it("não sugere excluir o que também aparece num 'serve'", () => {
    const naoServe = ["Manutenção de ar condicionado", "Instalação de ar condicionado", "Compra de ar condicionado split"];
    const r = sugerirTermos({ ...base, naoServe, serve: ["Manutenção de computadores e ar condicionado"] });
    expect(r.excluir.map((x) => x.termo)).not.toContain("condicionado");
  });

  it("conta cada edital uma vez, mesmo que repita a palavra", () => {
    const naoServe = ["ambulancia ambulancia ambulancia", "ambulancia", "outra coisa"];
    expect(sugerirTermos({ ...base, naoServe }).excluir).toEqual([]);
  });

  it("fica com a palavra sozinha em vez do par que a contém, e ignora palavras vazias e números", () => {
    const naoServe = ["Aquisição de pneus para veículos 2026", "Compra de pneus novos para frota", "Troca de pneus e câmaras"];
    expect(sugerirTermos({ ...base, naoServe }).excluir).toEqual([{ termo: "pneus", evidencias: 3 }]);
  });

  it("não repete o que já é termo do CNAE, aceito ou recusado", () => {
    const naoServe = ["Compra de pneus", "Troca de pneus", "Venda de pneus usados"];
    expect(sugerirTermos({ ...base, naoServe, existentes: ["pneus"] }).excluir).toEqual([]);
    expect(sugerirTermos({ ...base, naoServe, existentes: ["Pneus"] }).excluir).toEqual([]); // normaliza antes de comparar
    expect(sugerirTermos({ ...base, naoServe, existentes: ["pneus radiais"] }).excluir).toEqual([]);
  });

  it("sugere incluir o que se repete nos 'serve' que só a IA ligou ao CNAE", () => {
    const servePelaIa = ["Suporte técnico em help desk", "Serviço de help desk para a prefeitura", "Contratação de help desk 24 horas"];
    expect(sugerirTermos({ ...base, servePelaIa }).incluir).toEqual([{ termo: "help desk", evidencias: 3 }]);
    // um "não serve" com o mesmo termo derruba a sugestão
    expect(sugerirTermos({ ...base, servePelaIa, naoServe: ["Móveis para help desk"] }).incluir).toEqual([]);
  });

  it("ordena pelas evidências e respeita o limite", () => {
    const objetos = [...Array(5).fill("Tratores agrícolas"), ...Array(3).fill("Arados de disco")];
    // "agrícolas" também aparece 5 vezes, e só junto de "tratores": o par vence as palavras soltas
    const r = sugerirTermos({ ...base, naoServe: objetos, limite: 1 }).excluir;
    expect(r).toEqual([{ termo: "tratores agricolas", evidencias: 5 }]);
  });
});
