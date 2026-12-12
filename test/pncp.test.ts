import { describe, expect, it } from "vitest";
import { ClientePncp, dataPncp } from "../spike/pncp.js";
import { FIXTURE, fetchFalso, paginar } from "./fixtures/contratacoes.js";

const semDormir = async () => {};

describe("dataPncp", () => {
  it("formata AAAAMMDD", () => {
    expect(dataPncp(new Date("2026-03-05T00:00:00Z"))).toBe("20260305");
  });
});

describe("ClientePncp", () => {
  it("pagina até o fim e envia os parâmetros obrigatórios", async () => {
    const { fn, chamadas } = fetchFalso();
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir, tamanhoPagina: 2 });
    const r = await cli.publicadas(new Date("2026-12-06T00:00:00Z"), new Date("2026-12-12T00:00:00Z"), 6);
    const esperados = FIXTURE.filter((c) => c.modalidadeId === 6);
    expect(r.registros).toHaveLength(esperados.length);
    expect(r.paginasLidas).toBe(Math.ceil(esperados.length / 2));
    expect(r.falhas).toHaveLength(0);
    const u = new URL(chamadas[0]!);
    expect(u.pathname).toBe("/api/consulta/v1/contratacoes/publicacao");
    expect(u.searchParams.get("dataInicial")).toBe("20261206");
    expect(u.searchParams.get("dataFinal")).toBe("20261212");
    expect(u.searchParams.get("codigoModalidadeContratacao")).toBe("6");
    expect(u.searchParams.get("pagina")).toBe("1");
    expect(u.searchParams.get("tamanhoPagina")).toBe("2");
  });

  it("trata 204 como consulta vazia", async () => {
    const { fn } = fetchFalso();
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir });
    const r = await cli.publicadas(new Date(), new Date(), 99);
    expect(r.registros).toEqual([]);
    expect(r.falhas).toEqual([]);
  });

  it("tenta de novo com espera crescente em erro 500 e 429", async () => {
    const esperas: number[] = [];
    let n = 0;
    const fn = async () => {
      n++;
      if (n === 1) return { status: 500, ok: false, text: async () => "erro" };
      if (n === 2) return { status: 429, ok: false, text: async () => "devagar" };
      return { status: 200, ok: true, text: async () => JSON.stringify(paginar(FIXTURE.slice(0, 3), 1, 10)) };
    };
    const cli = new ClientePncp({ fetch: fn, dormir: async (ms) => void esperas.push(ms), esperaInicialMs: 100 });
    const r = await cli.publicadas(new Date(), new Date(), 6);
    expect(r.registros).toHaveLength(3);
    expect(r.novasTentativas).toBe(2);
    expect(esperas).toEqual([100, 200]);
  });

  it("registra a falha quando a página não volta depois de todas as tentativas", async () => {
    const fn = async () => ({ status: 503, ok: false, text: async () => "fora do ar" });
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir, tentativas: 3 });
    const r = await cli.publicadas(new Date(), new Date(), 6);
    expect(r.registros).toEqual([]);
    expect(r.falhas).toHaveLength(1);
    expect(r.falhas[0]!.status).toBe(503);
    expect(r.falhas[0]!.tentativas).toBe(3);
  });

  it("não insiste em erro 400 de parâmetro, mas cai para 50 se o tamanho de página for recusado", async () => {
    const tamanhos: string[] = [];
    const fn = async (url: string) => {
      const t = new URL(url).searchParams.get("tamanhoPagina")!;
      tamanhos.push(t);
      if (t !== "50") return { status: 400, ok: false, text: async () => "tamanhoPagina inválido" };
      return { status: 200, ok: true, text: async () => JSON.stringify(paginar(FIXTURE, 1, 50)) };
    };
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir, tamanhoPagina: 500 });
    const r = await cli.publicadas(new Date(), new Date(), 6);
    expect(tamanhos).toEqual(["500", "50"]);
    expect(r.tamanhoPaginaUsado).toBe(50);
    expect(r.registros).toHaveLength(FIXTURE.length);
  });

  it("segue para a próxima página quando uma página do meio falha", async () => {
    const fn = async (url: string) => {
      const p = Number(new URL(url).searchParams.get("pagina"));
      if (p === 2) return { status: 500, ok: false, text: async () => "erro" };
      return { status: 200, ok: true, text: async () => JSON.stringify(paginar(FIXTURE, p, 4)) };
    };
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir, tamanhoPagina: 4, tentativas: 2 });
    const r = await cli.publicadas(new Date(), new Date(), 6);
    expect(r.falhas).toHaveLength(1);
    expect(r.registros).toHaveLength(FIXTURE.length - 4);
  });
});
