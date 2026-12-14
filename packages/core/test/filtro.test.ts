import { describe, expect, it } from "vitest";
import { CNAES_EXEMPLO } from "../src/cnae/exemplo.js";
import { filtrar, objetoGenerico, type EditalParaFiltro, type PerfilFiltro } from "../src/filtro/filtrar.js";

const ITABELA = { latitude: -16.5732, longitude: -39.5593 };
const RECIFE = { latitude: -8.0476, longitude: -34.877 };
const AGORA = new Date("2026-12-13T12:00:00Z");

const perfil = (extra: Partial<PerfilFiltro> = {}): PerfilFiltro => ({
  modalidades: [4, 6, 8, 12],
  esferas: ["F", "E", "M", "D"],
  tiposOrgao: ["prefeitura", "camara", "autarquia", "estado", "federal", "outro"],
  valorMin: null,
  valorMax: null,
  base: ITABELA,
  raioKm: 150,
  atendeFora: false,
  cnaes: CNAES_EXEMPLO,
  ...extra,
});

const edital = (objeto: string, extra: Partial<EditalParaFiltro> = {}): EditalParaFiltro => ({
  modalidade: 8,
  objeto,
  informacaoComplementar: null,
  valorEstimado: "10000.00",
  sigiloso: false,
  dataEncerramento: new Date("2026-12-20T12:00:00Z"),
  orgao: { esfera: "M", tipo: "prefeitura" },
  municipio: ITABELA,
  ...extra,
});

const f = (e: EditalParaFiltro, p = perfil(), itens?: { descricao: string }[]) => filtrar(e, itens, p, AGORA);

describe("filtrar", () => {
  it("passa equipamento em qualquer lugar e devolve o CNAE", () => {
    const r = f(edital("Aquisição de impressoras laser", { municipio: RECIFE }));
    expect(r).toEqual({ passou: true, cnaes: ["4751-2/01"], motivo: null });
  });

  it("descarta com motivo: modalidade, esfera, tipo de órgão, prazo", () => {
    expect(f(edital("Aquisição de notebooks"), perfil({ modalidades: [6] })).motivo).toContain("modalidade 8");
    expect(f(edital("Aquisição de notebooks"), perfil({ esferas: ["F"] })).motivo).toContain("esfera M");
    expect(f(edital("Aquisição de notebooks"), perfil({ tiposOrgao: ["camara"] })).motivo).toContain("prefeitura");
    expect(f(edital("Aquisição de notebooks", { dataEncerramento: new Date("2026-12-01T00:00:00Z") })).motivo).toBe("prazo encerrado");
  });

  it("valor fora da faixa descarta; sigiloso não é descartado pelo valor", () => {
    const p = perfil({ valorMax: "5000.00" });
    expect(f(edital("Aquisição de notebooks"), p).motivo).toContain("acima do máximo");
    expect(f(edital("Aquisição de notebooks", { sigiloso: true, valorEstimado: "0.00" }), p).passou).toBe(true);
  });

  it("termo de excluir vence o de incluir", () => {
    const r = f(edital("Aquisição de monitor cardíaco"));
    expect(r.passou).toBe(false);
    expect(r.motivo).toContain("exclusão");
  });

  it("serviço presencial fora do raio sai com motivo; na região passa", () => {
    const fora = f(edital("Serviços de informática e help desk", { municipio: RECIFE }));
    expect(fora.passou).toBe(false);
    expect(fora.motivo).toContain("fora da região");
    expect(f(edital("Serviços de informática e help desk")).cnaes).toContain("6209-1/00");
    expect(f(edital("Serviços de informática e help desk", { municipio: null })).motivo).toContain("sem município");
    expect(f(edital("Serviços de informática e help desk", { municipio: RECIFE }), perfil({ atendeFora: true })).passou).toBe(true);
  });

  it("serviço sobre equipamento não conta como compra", () => {
    expect(f(edital("Fornecimento de toner")).cnaes).toEqual(["4751-2/01"]);
    expect(f(edital("Recarga de toner")).cnaes).toEqual(["9511-8/00"]);
  });

  it("motivo de serviço sobre equipamento só quando um termo de equipamento casou", () => {
    expect(f(edital("Contratação de serviços de limpeza")).motivo).toBe("nenhum termo de CNAE no objeto");
    expect(f(edital("Serviço de manutenção de notebooks e fornecimento de peças para impressoras")).passou).toBe(true);
  });

  it("objeto genérico passa pelos itens; sem itens é descartado", () => {
    const e = edital("Aquisição de material permanente");
    expect(f(e, perfil(), [{ descricao: "Notebook 15 polegadas" }]).passou).toBe(true);
    expect(f(e, perfil(), [{ descricao: "Cadeira giratória" }]).passou).toBe(false);
    expect(f(e).motivo).toBe("objeto genérico e sem itens");
  });

  it("itens não entram quando o objeto é específico", () => {
    expect(f(edital("Aquisição de cadeiras"), perfil(), [{ descricao: "Notebook" }]).passou).toBe(false);
  });
});

describe("objetoGenerico", () => {
  it("reconhece a lista de expressões", () => {
    expect(objetoGenerico("Aquisição de equipamentos diversos")).toBe(true);
    expect(objetoGenerico("Aquisição de computadores para as escolas")).toBe(false);
  });
});
