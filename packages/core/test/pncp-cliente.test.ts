import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ClientePncp, dataPncp } from "../src/pncp/cliente.js";
import { FIXTURE, fetchFalso, paginar } from "./__fixtures__/contratacoes.js";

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

describe("tamanho de página", () => {
  it("o padrão é 50, o máximo que a API aceita hoje", async () => {
    const { fn, chamadas } = fetchFalso();
    await new ClientePncp({ fetch: fn, dormir: semDormir }).publicadas(new Date(), new Date(), 6);
    expect(new URL(chamadas[0]!).searchParams.get("tamanhoPagina")).toBe("50");
  });

  it("um 400 de tamanho que outra consulta já rebaixou não vira falha: refaz com 50", async () => {
    const tamanhos: string[] = [];
    const fn = async (url: string) => {
      const t = new URL(url).searchParams.get("tamanhoPagina")!;
      tamanhos.push(t);
      if (t === "500") {
        cli.tamanhoPagina = 50; // a outra consulta chegou primeiro
        return { status: 400, ok: false, text: async () => "inválido" };
      }
      return { status: 200, ok: true, text: async () => JSON.stringify(paginar(FIXTURE, 1, 50)) };
    };
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir, tamanhoPagina: 500 });
    const r = await cli.publicadas(new Date(), new Date(), 6);
    expect(tamanhos).toEqual(["500", "50"]);
    expect(r.falhas).toEqual([]);
    expect(r.registros).toHaveLength(FIXTURE.length);
  });
});

describe("registros fora do schema", () => {
  it("um registro sem o número de controle vai para `invalidos` e os outros passam", async () => {
    const bom = FIXTURE[0]!;
    const pagina = { ...paginar([bom], 1, 10), data: [bom, { objetoCompra: "sem número de controle" }, bom] };
    const fn = async () => ({ status: 200, ok: true, text: async () => JSON.stringify(pagina) });
    const r = await new ClientePncp({ fetch: fn, dormir: semDormir }).publicadas(new Date(), new Date(), 6);
    expect(r.registros).toHaveLength(2);
    expect(r.invalidos).toEqual([{ pagina: 1, indice: 1, erro: expect.stringContaining("numeroControlePNCP") }]);
    expect(r.falhas).toEqual([]);
  });
});

describe("itens, arquivos e download", () => {
  const real = JSON.parse(readFileSync(new URL("./__fixtures__/pncp-real.json", import.meta.url), "utf8"));
  const resposta = (corpo: unknown, status = 200) => async (url: string) => {
    urls.push(url);
    return { status, ok: status < 400, text: async () => JSON.stringify(corpo) };
  };
  const urls: string[] = [];

  it("listarItens usa a base /api/pncp e lê os itens reais anonimizados", async () => {
    const cli = new ClientePncp({ fetch: resposta(real.itens), dormir: semDormir });
    const { itens, invalidos } = await cli.listarItens("12345678000195", 2026, 374);
    expect(urls.at(-1)).toBe("https://pncp.gov.br/api/pncp/v1/orgaos/12345678000195/compras/2026/374/itens");
    expect(itens).toHaveLength(3);
    expect(invalidos).toEqual([]);
    expect(itens[0]).toMatchObject({ numeroItem: 1, materialOuServico: "S", unidadeMedida: "unidade" });
  });

  it("item sem número entra em invalidos sem derrubar a lista; 204 vira lista vazia", async () => {
    const lista = [...real.itens, { descricao: "sem numero" }];
    const r = await new ClientePncp({ fetch: resposta(lista), dormir: semDormir }).listarItens("1", 2026, 1);
    expect(r.itens).toHaveLength(3);
    expect(r.invalidos).toHaveLength(1);
    const vazia = await new ClientePncp({ fetch: async () => ({ status: 204, ok: true, text: async () => "" }), dormir: semDormir }).listarArquivos("1", 2026, 1);
    expect(vazia.arquivos).toEqual([]);
  });

  it("listarArquivos lê os arquivos reais anonimizados e ignora os desativados", async () => {
    const lista = [...real.arquivos, { ...real.arquivos[0], sequencialDocumento: 9, statusAtivo: false }];
    const { arquivos } = await new ClientePncp({ fetch: resposta(lista), dormir: semDormir }).listarArquivos("1", 2026, 1);
    expect(arquivos.map((a: { sequencialDocumento: number }) => a.sequencialDocumento)).toEqual([1, 2]);
    expect(urls.at(-1)).toContain("/arquivos");
  });

  it("baixarArquivo devolve o corpo em stream e recusa servidores de fora", async () => {
    const corpo = new Blob(["%PDF-1.4 teste"]).stream();
    const fn = async () => ({
      status: 200,
      ok: true,
      text: async () => "",
      body: corpo,
      headers: { get: (n: string) => ({ "content-type": "application/pdf", "content-length": "14" })[n] ?? null },
    });
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir });
    const r = await cli.baixarArquivo("https://pncp.gov.br/pncp-api/v1/orgaos/1/compras/2026/1/arquivos/1");
    expect(r).toMatchObject({ tipo: "application/pdf", tamanho: 14 });
    expect(await new Response(r.corpo).text()).toBe("%PDF-1.4 teste");
    await expect(cli.baixarArquivo("https://exemplo.com/arquivo.pdf")).rejects.toThrow(/recusado/);
    await expect(cli.baixarArquivo("http://pncp.gov.br/x")).rejects.toThrow(/recusado/);
  });

  it("baixarArquivo tenta de novo em 503", async () => {
    let n = 0;
    const fn = async () => {
      n++;
      if (n === 1) return { status: 503, ok: false, text: async () => "fora" };
      return { status: 200, ok: true, text: async () => "", body: new Blob(["x"]).stream() };
    };
    const cli = new ClientePncp({ fetch: fn, dormir: semDormir });
    await cli.baixarArquivo("https://pncp.gov.br/a");
    expect(n).toBe(2);
  });
});

describe("ClientePncp.contar", () => {
  const resposta = (corpo: unknown, status = 200) => new Response(corpo === null ? null : JSON.stringify(corpo), { status });

  it("lê só a primeira página, com o município no filtro, e devolve o total", async () => {
    const urls: string[] = [];
    const cliente = new ClientePncp({ fetch: (async (u: string) => (urls.push(u), resposta({ data: [], totalRegistros: 17, totalPaginas: 2 }))) as unknown as typeof fetch });
    expect(await cliente.contar("/v1/contratacoes/publicacao", { dataInicial: "20261001", codigoMunicipioIbge: "2914653" })).toBe(17);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("codigoMunicipioIbge=2914653");
    expect(urls[0]).toContain("pagina=1");
    expect(urls[0]).toContain("tamanhoPagina=10");
  });

  it("204 (sem conteúdo) conta zero", async () => {
    const cliente = new ClientePncp({ fetch: (async () => resposta(null, 204)) as unknown as typeof fetch });
    expect(await cliente.contar("/v1/contratacoes/publicacao", {})).toBe(0);
  });
});
