import { describe, expect, it } from "vitest";
import { dataLocal, janelaPadrao } from "../src/janela.js";
import { conexaoRedis } from "../src/filas.js";

describe("janela", () => {
  it("usa a data civil de America/Bahia: 01:00 UTC ainda é o dia anterior em Itabela", () => {
    expect(dataLocal(new Date("2026-12-13T01:00:00Z"), "America/Bahia").toISOString()).toBe("2026-12-12T00:00:00.000Z");
    expect(dataLocal(new Date("2026-12-13T03:00:00Z"), "America/Bahia").toISOString()).toBe("2026-12-13T00:00:00.000Z");
  });

  it("a janela padrão é ontem e hoje", () => {
    const j = janelaPadrao(new Date("2026-12-13T15:00:00Z"), "America/Bahia");
    expect([j.de.toISOString(), j.ate.toISOString()]).toEqual(["2026-12-12T00:00:00.000Z", "2026-12-13T00:00:00.000Z"]);
  });
});

describe("conexaoRedis", () => {
  it("lê host, porta, senha e base da URL e libera as tentativas do worker", () => {
    expect(conexaoRedis("redis://:s%40nha@10.0.0.5:6390/2")).toMatchObject({
      host: "10.0.0.5",
      port: 6390,
      password: "s@nha",
      db: 2,
      maxRetriesPerRequest: null,
    });
    expect(conexaoRedis("redis://127.0.0.1")).toMatchObject({ port: 6379, password: undefined, db: undefined });
  });
});
