import { describe, expect, it } from "vitest";
import { calcularRanking, criterioPrazo, criterioValor, type EntradaRanking } from "../src/ranking/index.js";

const ITABELA = { latitude: -16.5732, longitude: -39.5593 };
const EUNAPOLIS = { latitude: -16.3715, longitude: -39.5821 };
const AGORA = new Date("2026-12-14T12:00:00Z"); // segunda-feira
const FRETE = [
  { ateKm: 50, nota: 1 },
  { ateKm: 150, nota: 0.7 },
  { ateKm: 400, nota: 0.4 },
];

const entrada = (extra: Partial<EntradaRanking["edital"]> = {}, cnaes = [{ codigo: "9511-8/00", encaixe: "alto" }]): EntradaRanking => ({
  edital: {
    modalidade: 6,
    valorEstimado: "45000.00",
    sigiloso: false,
    dataEncerramento: new Date("2026-12-23T12:00:00Z"), // 7 dias úteis
    municipio: EUNAPOLIS,
    itens: [{ beneficioMeEpp: "exclusiva" }],
    ...extra,
  },
  cnaes,
  empresa: { porte: "ME", valorMin: "5000.00", valorMax: "200000.00", base: ITABELA, raioKm: 150, atendeFora: false, tipoCnae: { "9511-8/00": "servico_presencial" } },
  config: { pesos: { encaixe: 30, me_epp: 20, distancia: 15, valor: 15, prazo: 10, documentos: 10 }, tetoMeEpp: "80000.00", faixasFrete: FRETE },
});

describe("ranking", () => {
  it("exemplo do escopo: manutenção em Eunápolis, encaixe alto, exclusiva ME/EPP, R$ 45 mil", () => {
    const r = calcularRanking(entrada(), AGORA);
    expect(r.eliminado).toBe(false);
    expect(r.nota).toBeGreaterThan(80);
    expect(Object.keys(r.criterios)).toHaveLength(6);
    expect(r.criterios.me_epp?.nota).toBe(1);
    expect(r.criterios.distancia?.nota).toBeGreaterThan(0.8);
  });

  it("prazo encerrado elimina com motivo e nota zero", () => {
    const r = calcularRanking(entrada({ dataEncerramento: new Date("2026-12-10T12:00:00Z") }), AGORA);
    expect(r).toMatchObject({ eliminado: true, motivoEliminacao: "prazo encerrado", nota: 0 });
  });

  it("sem CNAE compatível elimina", () => {
    expect(calcularRanking(entrada({}, []), AGORA).motivoEliminacao).toMatch(/nenhum CNAE/);
  });

  it("serviço remoto não entra na soma: a distância some do denominador", () => {
    const e = entrada({ municipio: { latitude: -8.05, longitude: -34.88 } });
    e.empresa.tipoCnae["9511-8/00"] = "servico_remoto";
    const r = calcularRanking(e, AGORA);
    expect(r.criterios.distancia?.ignorado).toBe(true);
    expect(r.nota).toBeGreaterThan(80);
  });

  it("equipamento usa a faixa de frete e além da última faixa vale zero", () => {
    const e = entrada({ municipio: { latitude: -12.97, longitude: -38.5 } }); // Salvador, ~500 km
    e.empresa.tipoCnae["9511-8/00"] = "equipamento";
    expect(calcularRanking(e, AGORA).criterios.distancia?.nota).toBe(0);
  });

  it("ME/EPP: cota 0,5; sem informação usa o teto; acima do teto, zero", () => {
    expect(calcularRanking(entrada({ itens: [{ beneficioMeEpp: "cota_reservada" }] }), AGORA).criterios.me_epp?.nota).toBe(0.5);
    expect(calcularRanking(entrada({ itens: [] }), AGORA).criterios.me_epp?.nota).toBe(1);
    expect(calcularRanking(entrada({ itens: [], valorEstimado: "900000.00" }), AGORA).criterios.me_epp?.nota).toBe(0);
  });

  it("valor: sigiloso 0,5 com motivo; acima da faixa cai proporcionalmente", () => {
    expect(criterioValor(null, true, null, null)).toEqual({ nota: 0.5, motivo: "valor sigiloso" });
    expect(criterioValor("400000.00", false, "5000", "200000").nota).toBe(0.5);
  });

  it("prazo: menos de 3 dias úteis marca alerta; dispensa tem régua própria", () => {
    const c = criterioPrazo(6, new Date("2026-12-16T12:00:00Z"), AGORA); // 2 dias úteis
    expect(c.alerta).toBe(true);
    expect(criterioPrazo(8, new Date("2026-12-17T12:00:00Z"), AGORA).nota).toBe(1); // 3 dias úteis
    expect(criterioPrazo(6, new Date("2026-12-17T12:00:00Z"), AGORA).nota).toBe(0.3);
  });
});

describe("eliminação pela ficha", () => {
  const longe = { latitude: -12.97, longitude: -38.5 }; // Salvador, fora do raio de 150 km

  it("visita técnica obrigatória fora do raio elimina com motivo", () => {
    const r = calcularRanking({ ...entrada({ municipio: longe }), visitaTecnicaObrigatoria: true }, AGORA);
    expect(r.eliminado).toBe(true);
    expect(r.motivoEliminacao).toMatch(/visita técnica obrigatória/);
  });

  it("visita obrigatória dentro do raio, ou empresa que atende fora, não elimina", () => {
    expect(calcularRanking({ ...entrada(), visitaTecnicaObrigatoria: true }, AGORA).eliminado).toBe(false);
    const e = { ...entrada({ municipio: longe }), visitaTecnicaObrigatoria: true };
    e.empresa.atendeFora = true;
    expect(calcularRanking(e, AGORA).eliminado).toBe(false);
  });
});
