import { describe, expect, it } from "vitest";
import { classificarOrgao } from "../src/orgao/classificar.js";
import { editalNaRegiao } from "../src/regiao.js";

const tipo = (esfera: "F" | "E" | "M" | "D" | null, poder: string | null, razaoSocial: string) =>
  classificarOrgao({ esfera, poder, razaoSocial });

describe("classificarOrgao", () => {
  it("câmara municipal vira camara, pelo poder ou pelo nome", () => {
    expect(tipo("M", "L", "CAMARA MUNICIPAL DE ITABELA")).toBe("camara");
    expect(tipo("M", null, "Câmara de Vereadores de Porto Seguro")).toBe("camara");
  });
  it("prefeitura, fundo e secretaria municipais", () => {
    expect(tipo("M", "E", "MUNICIPIO DE ITABELA")).toBe("prefeitura");
    expect(tipo("M", "E", "FUNDO MUNICIPAL DE SAUDE DE ITABELA")).toBe("prefeitura");
  });
  it("autarquia vence a esfera", () => {
    expect(tipo("M", "E", "SERVICO AUTONOMO DE AGUA E ESGOTO")).toBe("autarquia");
    expect(tipo("E", "E", "Instituto de Previdência do Estado")).toBe("autarquia");
  });
  it("estado, federal e o que não se sabe", () => {
    expect(tipo("E", "E", "SECRETARIA DA SAUDE DO ESTADO DA BAHIA")).toBe("estado");
    expect(tipo("D", "E", "SECRETARIA DE SAUDE DO DF")).toBe("estado");
    expect(tipo("F", "E", "MINISTERIO DA SAUDE")).toBe("federal");
    expect(tipo(null, null, "ORGAO QUALQUER")).toBe("outro");
    expect(tipo("M", "E", "CONSORCIO INTERMUNICIPAL DE SAUDE")).toBe("outro");
  });
});

describe("editalNaRegiao", () => {
  const base = { latitude: -16.5732, longitude: -39.5593 }; // Itabela
  const empresa = { base, raioKm: 150 };
  it("município a ~100 km com raio de 150 km está na região", () => {
    const r = editalNaRegiao({ municipio: { latitude: -15.7, longitude: -39.4 } }, empresa); // ~100 km ao norte
    expect(r.naRegiao).toBe(true);
    expect(r.distanciaKm).toBeGreaterThan(90);
    expect(r.distanciaKm).toBeLessThan(110);
  });
  it("município distante fica fora, com motivo", () => {
    const r = editalNaRegiao({ municipio: { latitude: -12.9714, longitude: -38.5014 } }, empresa);
    expect(r.naRegiao).toBe(false);
    expect(r.motivo).toContain("fora");
  });
  it("sem município fica fora, com motivo", () => {
    expect(editalNaRegiao({ municipio: null }, empresa)).toMatchObject({ naRegiao: false, distanciaKm: null });
  });
});
