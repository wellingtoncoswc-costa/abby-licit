import { describe, expect, it } from "vitest";
import { distanciaKm, municipiosNoRaio } from "../src/regiao.js";

const itabela = { nome: "Itabela", latitude: -16.5732, longitude: -39.5593 };
const eunapolis = { nome: "Eunápolis", latitude: -16.3715, longitude: -39.5821 };
const salvador = { nome: "Salvador", latitude: -12.9714, longitude: -38.5014 };

describe("região", () => {
  it("Haversine: Itabela a Eunápolis fica perto de 22 km", () => {
    expect(distanciaKm(itabela, eunapolis)).toBeGreaterThan(21);
    expect(distanciaKm(itabela, eunapolis)).toBeLessThan(24);
  });

  it("municipiosNoRaio devolve os do raio, do mais perto ao mais longe", () => {
    const r = municipiosNoRaio(itabela, 50, [salvador, eunapolis, itabela]);
    expect(r.map((x) => x.municipio.nome)).toEqual(["Itabela", "Eunápolis"]);
    expect(r[0]?.distanciaKm).toBe(0);
    expect(municipiosNoRaio(itabela, 600, [salvador])).toHaveLength(1);
  });

  it("ignora município sem coordenada e base sem coordenada", () => {
    expect(municipiosNoRaio(itabela, 1000, [{ latitude: null, longitude: null }])).toEqual([]);
    expect(municipiosNoRaio({ latitude: null, longitude: null }, 1000, [eunapolis])).toEqual([]);
  });
});
