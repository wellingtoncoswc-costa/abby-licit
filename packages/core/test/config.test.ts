import { describe, expect, it } from "vitest";
import { lerConfig } from "../src/config.js";

const base = {
  DATABASE_URL: "postgres://x",
  REDIS_URL: "redis://x",
  S3_ENDPOINT: "http://x",
  S3_BUCKET: "b",
  S3_ACCESS_KEY: "a",
  S3_SECRET_KEY: "s",
  IA_MODELO_TRIAGEM: "m1",
  IA_MODELO_LEITURA: "m2",
  SESSAO_SEGREDO: "x".repeat(32),
};

describe("lerConfig", () => {
  it("aceita o mínimo e aplica padrões", () => {
    const c = lerConfig(base);
    expect(c.FUSO).toBe("America/Bahia");
    expect(c.S3_REGIAO).toBe("us-east-1");
  });

  it("lista tudo o que falta, em português", () => {
    expect(() => lerConfig({})).toThrow(/Configuração inválida[\s\S]*DATABASE_URL[\s\S]*SESSAO_SEGREDO/);
  });

  it("recusa segredo de sessão curto", () => {
    expect(() => lerConfig({ ...base, SESSAO_SEGREDO: "curto" })).toThrow(/SESSAO_SEGREDO/);
  });
});
