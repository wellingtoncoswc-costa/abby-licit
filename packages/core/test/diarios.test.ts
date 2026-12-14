import { describe, expect, it } from "vitest";
import { acharPar, chaveProcesso } from "../src/diarios/vincular.js";
import { leitorDoFormato, registrarLeitor } from "../src/diarios/leitor.js";
import { esquemaAviso } from "../src/ia/prompts/aviso-diario.js";
import { recortarAtos } from "../src/diarios/recortar.js";

const pag = (numero: number, texto: string) => ({ numero, texto, ocr: false });

describe("recorte de atos", () => {
  const paginas = [
    pag(1, "DIÁRIO OFICIAL DE ITABELA\nEdição 123\nPORTARIA Nº 10/2026\nNomeia servidor para o cargo X.\nAVISO DE LICITAÇÃO\nPREGÃO ELETRÔNICO Nº 5/2026\nO município torna público o pregão para manutenção de computadores."),
    pag(2, "Abertura em 20/12/2026 às 9h. Edital em www.itabela.ba.gov.br.\nEXTRATO DE CONTRATO Nº 3/2026\nContratada: Empresa X. Valor R$ 10.000,00."),
  ];

  it("separa três atos e guarda as páginas", () => {
    const atos = recortarAtos(paginas);
    expect(atos.map((a) => a.titulo)).toEqual(["PORTARIA Nº 10/2026", "AVISO DE LICITAÇÃO", "EXTRATO DE CONTRATO Nº 3/2026"]);
    expect(atos.map((a) => a.licitacao)).toEqual([false, true, false]);
    expect(atos[1]).toMatchObject({ paginaInicial: 1, paginaFinal: 2 });
    expect(atos[1]!.texto).toContain("PREGÃO ELETRÔNICO Nº 5/2026");
    expect(atos[1]!.texto).toContain("Abertura em 20/12/2026");
    expect(atos[0]!.texto).not.toContain("DIÁRIO OFICIAL");
  });
});

describe("vínculo com o PNCP", () => {
  const pncp = [
    { id: 1, orgao: "MUNICIPIO DE ITABELA", numeroProcesso: "0123/2026", objeto: "Manutenção de computadores", dataAbertura: null },
    { id: 2, orgao: "MUNICIPIO DE PORTO SEGURO", numeroProcesso: "0123/2026", objeto: "Outro", dataAbertura: null },
  ];

  it("normaliza o número do processo", () => {
    expect(chaveProcesso("Processo nº 0123/2026")).toEqual({ numero: "123/26", prefixo: "" });
    expect(chaveProcesso("DISP017/2026")).toEqual({ numero: "17/26", prefixo: "DISP" });
    expect(chaveProcesso("sem número")).toBeNull();
  });

  it("acha o par pelo processo e pelo órgão, e não confunde órgãos", () => {
    const aviso = { orgao: "Prefeitura Municipal de Itabela", numeroProcesso: "123/26", objeto: "x", dataAbertura: null };
    expect(acharPar(aviso, pncp)).toBe(1);
    expect(acharPar({ ...aviso, orgao: "Prefeitura de Eunápolis" }, pncp)).toBeNull();
  });

  it("o mesmo número em modalidades diferentes só vale com objeto parecido", () => {
    const c = [{ id: 7, orgao: "MUNICIPIO DE ITABELA", numeroProcesso: "PP017/2026", objeto: "Aquisição de merenda escolar", dataAbertura: null }];
    const disp = { orgao: null, numeroProcesso: "DISP017/2026", objeto: "Videomonitoramento das escolas", dataAbertura: null };
    expect(acharPar(disp, c)).toBeNull();
    expect(acharPar({ ...disp, numeroProcesso: "PP017/2026" }, c)).toBe(7);
    // um dos lados sem prefixo: precisa do objeto parecido
    const sem = [{ ...c[0]!, numeroProcesso: "17/2026" }];
    expect(acharPar(disp, sem)).toBeNull();
    expect(acharPar({ ...disp, objeto: "Aquisição de merenda para escolas" }, sem)).toBe(7);
  });

  it("sem número, vale órgão, dia da abertura e objeto parecidos", () => {
    const aviso = { orgao: "Prefeitura de Itabela", numeroProcesso: null, objeto: "Manutenção de computadores da prefeitura", dataAbertura: new Date("2026-12-20T12:00:00Z") };
    const c = [{ ...pncp[0]!, numeroProcesso: null, dataAbertura: new Date("2026-12-20T13:00:00Z") }];
    expect(acharPar(aviso, c)).toBe(1);
    expect(acharPar({ ...aviso, dataAbertura: new Date("2026-12-30T12:00:00Z") }, c)).toBeNull();
  });
});

describe("leitores e aviso", () => {
  it("o registro acha o leitor pelo formato e recusa o que não existe", () => {
    registrarLeitor({ formato: "falso", listarEdicoes: async () => [], baixar: async () => new Uint8Array() });
    expect(leitorDoFormato("falso").formato).toBe("falso");
    expect(() => leitorDoFormato("nenhum")).toThrow(/formato/);
    expect(() => leitorDoFormato(null)).toThrow();
  });

  it("o schema aceita o não-licitação com campos nulos", () => {
    const nulos = { nao_e_licitacao: true, orgao: null, modalidade: null, numero_processo: null, objeto: null, valor: null, data_abertura: null, onde_obter_edital: null };
    expect(esquemaAviso.safeParse(nulos).success).toBe(true);
  });
});
