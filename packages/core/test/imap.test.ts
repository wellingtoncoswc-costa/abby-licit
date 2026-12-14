import { describe, expect, it } from "vitest";
import { criarColetorImap, modalidadePncp } from "../src/diarios/formatos/imap-transparencia.js";
import { coletorDoFormato, registrarColetor } from "../src/diarios/leitor.js";
import licitacoes from "./__fixtures__/imap/licitacoes.json" with { type: "json" };
import contratacaoDireta from "./__fixtures__/imap/contratacao-direta.json" with { type: "json" };

const AGORA = new Date("2026-12-14T12:00:00Z");
const FONTE = { url: "https://transparencia.itabela.ba.gov.br", codigoOrgao: "1686" };
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

/** `fetch` falso que responde pela rota e guarda cada chamada, com as pausas pedidas. */
function api(respostas: Record<string, () => Response>) {
  const chamadas: { url: string; ua: string | null }[] = [];
  const esperas: number[] = [];
  const fetchFalso = (async (url: string, init?: RequestInit) => {
    chamadas.push({ url, ua: new Headers(init?.headers).get("user-agent") });
    const rota = Object.keys(respostas).find((r) => url.includes(r))!;
    return respostas[rota]!();
  }) as unknown as typeof fetch;
  return { chamadas, esperas, coletor: criarColetorImap({ fetch: fetchFalso, esperar: async (ms) => void esperas.push(ms) }) };
}

const tudo = () => ({ "/api/Licitacoes": () => json(licitacoes), "/api/ContratacaoDireta": () => json(contratacaoDireta) });

describe("coletor da IMAP", () => {
  it("devolve uma licitação por detalhes, só as em andamento e recentes", async () => {
    const { coletor } = api(tudo());
    const { editais } = await coletor.coletar(FONTE, AGORA);
    const chaves = editais.map((e) => e.chave);
    expect(chaves).toEqual(["licitacao-173726", "licitacao-173783", "licitacao-174183", "licitacao-174200", "contratacao-direta-173174", "contratacao-direta-173099"]);
    expect(chaves.filter((c) => c === "licitacao-173726")).toHaveLength(1); // as três linhas do contrato viraram uma
    expect(chaves).not.toContain("licitacao-100001"); // finalizada
    expect(chaves).not.toContain("licitacao-100002"); // em andamento, mas de 2020
  });

  it("converte modalidade, número, datas de Bahia e objeto", async () => {
    const { coletor } = api(tudo());
    const { editais } = await coletor.coletar(FONTE, AGORA);
    const por = (c: string) => editais.find((e) => e.chave === c)!;
    expect(por("licitacao-174183")).toMatchObject({ modalidade: 4, numeroProcesso: "007/2026" });
    expect(por("licitacao-174183").dataAbertura?.toISOString()).toBe("2026-12-20T12:00:00.000Z"); // 09:00 em Bahia
    expect(por("licitacao-174183").dataPublicacao?.toISOString()).toBe("2026-11-26T13:23:55.000Z");
    expect(por("licitacao-173726").modalidade).toBe(7);
    expect(por("licitacao-173783")).toMatchObject({ modalidade: 12, dataAbertura: null });
    expect(por("licitacao-174200").modalidade).toBeNull(); // tomada de preço não tem código no PNCP
    expect(por("contratacao-direta-173174")).toMatchObject({ modalidade: 8, numeroProcesso: "DISP017/2026" });
    expect(por("contratacao-direta-173099").modalidade).toBe(9);
  });

  it("nas contratações diretas ignora a linha tabela 4 e as finalizadas", async () => {
    const { coletor } = api(tudo());
    const { editais } = await coletor.coletar(FONTE, AGORA);
    const diretas = editais.filter((e) => e.chave.startsWith("contratacao-direta"));
    expect(diretas.map((e) => e.numeroProcesso)).toEqual(["DISP017/2026", "INEX017/2026"]);
  });

  it("conta a linha inválida, sem derrubar a rodada", async () => {
    const { coletor } = api(tudo());
    expect((await coletor.coletar(FONTE, AGORA)).invalidos).toBe(1);
  });

  it("faz uma chamada de cada, em sequência, com pausa e user-agent do sistema", async () => {
    const { coletor, chamadas, esperas } = api(tudo());
    await coletor.coletar(FONTE, AGORA);
    expect(chamadas.map((c) => c.url)).toEqual([
      "https://api.imap.org.br/api/Licitacoes?cod_orgao_org=1686",
      "https://api.imap.org.br/api/ContratacaoDireta?cod_orgao_org=1686",
    ]);
    expect(esperas).toEqual([3000]);
    expect(chamadas[0]!.ua).toMatch(/^AbbyLicit\//);
    expect(chamadas[0]!.ua).not.toMatch(/@/); // nenhum dado pessoal no user-agent
  });

  it("429 e 5xx esperam mais a cada tentativa e depois passam", async () => {
    const falhas = [json({}, 429), json({}, 503)];
    const { coletor, esperas } = api({ ...tudo(), "/api/Licitacoes": () => falhas.shift() ?? json(licitacoes) });
    const { editais } = await coletor.coletar(FONTE, AGORA);
    expect(editais.length).toBeGreaterThan(0);
    expect(esperas).toEqual([2000, 4000, 3000]); // duas esperas de nova tentativa e a pausa entre as chamadas
  });

  it("desiste depois de três tentativas e 4xx não repete", async () => {
    const a = api({ ...tudo(), "/api/Licitacoes": () => json({}, 500) });
    await expect(a.coletor.coletar(FONTE, AGORA)).rejects.toThrow(/3 tentativas.*HTTP 500/);
    const b = api({ ...tudo(), "/api/Licitacoes": () => json({}, 404) });
    await expect(b.coletor.coletar(FONTE, AGORA)).rejects.toThrow(/recusado.*404/);
    expect(b.chamadas).toHaveLength(1);
  });

  it("resposta que não é lista é erro", async () => {
    const { coletor } = api({ ...tudo(), "/api/Licitacoes": () => json({ erro: "x" }) });
    await expect(coletor.coletar(FONTE, AGORA)).rejects.toThrow(/não é uma lista/);
  });

  it("registra o coletor pelo formato e monta o link do portal", () => {
    const { coletor } = api(tudo());
    registrarColetor(coletor);
    expect(coletorDoFormato("imap-transparencia")).toBe(coletor);
    expect(coletorDoFormato("outro")).toBeNull();
    expect(coletor.linkPortal(FONTE)).toBe("https://transparencia.itabela.ba.gov.br/editais-licitacoes");
  });

  it("mapeia as modalidades da IMAP para os códigos do PNCP", () => {
    expect(modalidadePncp("Pregão Eletrônico", "x")).toBe(6);
    expect(modalidadePncp("Concorrência", "obra")).toBe(5);
    expect(modalidadePncp("Chamada Pública", "x")).toBeNull();
    expect(modalidadePncp("Convite", "x")).toBeNull();
    expect(modalidadePncp(null, "x")).toBeNull();
  });
});
