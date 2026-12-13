import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contratacaoSchema } from "../src/pncp/schemas.js";
import { contratacaoParaEdital, itemParaItemNovo, parseDataPncp } from "../src/pncp/mapear.js";

const real = JSON.parse(readFileSync(new URL("./__fixtures__/pncp-real.json", import.meta.url), "utf8"));
const contratacao = () => contratacaoSchema.parse(structuredClone(real.contratacao));

describe("contratacaoParaEdital", () => {
  it("mapeia uma contratação real anonimizada", () => {
    const { edital, orgao } = contratacaoParaEdital(contratacao());
    expect(edital).toMatchObject({
      fonte: "pncp",
      chaveFonte: "12345678000195-1-000374/2026",
      numeroProcesso: "2295",
      modalidade: 8,
      valorEstimado: "5364.85",
      sigiloso: false,
      srp: false,
      situacao: "Divulgada no PNCP",
      uf: "RS",
      municipioIbge: 4323770,
    });
    expect(edital.dataPublicacao?.toISOString()).toBe("2026-12-12T03:10:14.000Z"); // 00:10 em Brasília
    expect(edital.dataEncerramento).toBeNull();
    expect(orgao).toEqual({ cnpj: "12345678000195", razaoSocial: "MUNICIPIO DE EXEMPLO", esfera: "M", poder: "N" });
    expect(edital.bruto.amparoLegal).toBeDefined(); // campo fora do schema é guardado em `bruto`
  });

  it("registro com campos faltando ainda vira edital, e valor zero é sigiloso", () => {
    const c = contratacaoSchema.parse({
      numeroControlePNCP: "1-1-1/2026",
      orgaoEntidade: { cnpj: "1", razaoSocial: "X" },
      valorTotalEstimado: 0,
    });
    const { edital } = contratacaoParaEdital(c);
    expect(edital).toMatchObject({ objeto: "", valorEstimado: "0.00", sigiloso: true, municipioIbge: null, uf: null });
  });

  it("hash muda com a data de encerramento e não muda com a ordem dos campos", () => {
    const a = contratacao();
    const h = contratacaoParaEdital(a).edital.hashConteudo;
    const embaralhada = contratacaoSchema.parse(Object.fromEntries(Object.entries(structuredClone(real.contratacao)).reverse()));
    expect(contratacaoParaEdital(embaralhada).edital.hashConteudo).toBe(h);
    expect(contratacaoParaEdital({ ...a, dataEncerramentoProposta: "2026-12-20T10:00:00" }).edital.hashConteudo).not.toBe(h);
    expect(contratacaoParaEdital({ ...a, objetoCompra: "Outro objeto" }).edital.hashConteudo).not.toBe(h);
  });
});

describe("parseDataPncp", () => {
  it("lê hora sem fuso como Brasília e respeita fuso explícito", () => {
    expect(parseDataPncp("2026-12-12T10:00:00")?.toISOString()).toBe("2026-12-12T13:00:00.000Z");
    expect(parseDataPncp("2026-12-12T10:00:00Z")?.toISOString()).toBe("2026-12-12T10:00:00.000Z");
    expect(parseDataPncp(null)).toBeNull();
    expect(parseDataPncp("lixo")).toBeNull();
  });
});

describe("itemParaItemNovo", () => {
  it("mapeia o item real e o benefício ME/EPP", () => {
    expect(itemParaItemNovo(real.itens[0])).toEqual({
      numero: 1,
      materialServico: "S",
      descricao: "Kit elo bucha pino esteira",
      quantidade: "1",
      unidade: "unidade",
      valorUnitarioEstimado: "748.00",
      catalogoCodigo: null,
      beneficioMeEpp: null,
    });
    expect(itemParaItemNovo({ ...real.itens[0], tipoBeneficio: 1 }).beneficioMeEpp).toBe("exclusiva");
    expect(itemParaItemNovo({ ...real.itens[0], tipoBeneficio: 3 }).beneficioMeEpp).toBe("cota_reservada");
  });
});
