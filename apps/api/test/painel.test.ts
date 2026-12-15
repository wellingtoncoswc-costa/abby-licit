import argon2 from "argon2";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { configuracao, editalArquivo, empresa, empresaCnae, gravarSugestao, ficha, salvarClassificacao, salvarRanking, semearMunicipios, upsertEdital, usuario, usuarioEmpresa } from "@abby-licit/db";
import { contratacaoParaEdital, type Contratacao } from "@abby-licit/core";
import { SessoesMemoria } from "../src/auth/sessao.js";
import { criarServidor } from "../src/servidor.js";

const SENHA = "senha-de-teste-123";
const FUTURO = "2027-02-10T10:00:00";

const contratacao = (n: number, extra: Partial<Contratacao> = {}): Contratacao => ({
  numeroControlePNCP: `55555555000191-1-${String(n).padStart(6, "0")}/2026`,
  orgaoEntidade: { cnpj: "55555555000191", razaoSocial: "MUNICIPIO FICTICIO", esferaId: "M" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
  modalidadeId: 6,
  objetoCompra: `Manutenção de computadores lote ${n}`,
  valorTotalEstimado: 45000,
  dataEncerramentoProposta: FUTURO,
  ...extra,
});

describe.skipIf(!process.env.DATABASE_URL_TESTE)("api do painel", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let app: Awaited<ReturnType<typeof criarServidor>>;
  let cookie: string;
  let cookieB: string;
  let empresaId: number;
  let outraEmpresaId: number;
  let guardados: Map<string, Uint8Array>;

  async function novoUsuario(email: string, razao: string) {
    const [e] = await base.db.insert(empresa).values({ razaoSocial: razao, porte: "ME", municipioBaseIbge: 2914653 }).returning();
    await base.db.insert(configuracao).values({ empresaId: e!.id });
    const [u] = await base.db.insert(usuario).values({ email, nome: email, senhaHash: await argon2.hash(SENHA) }).returning();
    await base.db.insert(usuarioEmpresa).values({ usuarioId: u!.id, empresaId: e!.id });
    const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, senha: SENHA } });
    return { empresaId: e!.id, cookie: `${r.cookies[0]!.name}=${r.cookies[0]!.value}` };
  }

  const criar = async (n: number, nota: number, extra: Partial<Contratacao> = {}, r: { eliminado?: boolean; motivo?: string; empresa?: number } = {}) => {
    const { edital: e, orgao } = contratacaoParaEdital(contratacao(n, extra));
    const { id } = await upsertEdital(base.db, e, { ...orgao, tipo: "prefeitura", municipioIbge: e.municipioIbge, uf: e.uf });
    const emp = r.empresa ?? empresaId;
    await salvarClassificacao(base.db, { editalId: id, empresaId: emp, hashEntrada: "h", cnaes: [{ codigo: "9511-8/00", encaixe: "alto" }], tipo: "servico", loteMisto: false, motivo: `Manutenção ${n}.` });
    await salvarRanking(base.db, {
      editalId: id,
      empresaId: emp,
      nota: nota.toFixed(2),
      criterios: { encaixe: { nota: 1, motivo: "encaixe alto" }, prazo: { nota: 0.5, motivo: "5 dias úteis" } },
      eliminado: r.eliminado ?? false,
      motivoEliminacao: r.motivo ?? null,
    });
    return id;
  };

  const get = (url: string, c = cookie) => app.inject({ method: "GET", url, headers: { cookie: c } });

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    guardados = new Map([["editais/1/1.pdf", new TextEncoder().encode("%PDF-1.4 fake")]]);
    app = await criarServidor({
      db: base.db,
      sessoes: new SessoesMemoria(),
      segredo: "s".repeat(32),
      webOrigem: "http://localhost:5173",
      limiteLogin: 1000,
      armazenamento: { put: async () => {}, get: async (k) => guardados.get(k)! },
    });
    await semearMunicipios(base.db);
    ({ empresaId, cookie } = await novoUsuario("a@painel.com", "Empresa A"));
    ({ empresaId: outraEmpresaId, cookie: cookieB } = await novoUsuario("b@painel.com", "Empresa B"));
  });
  afterAll(async () => {
    await app?.close();
    await base?.apagar();
  });

  it("exige sessão", async () => {
    expect((await app.inject({ method: "GET", url: "/editais" })).statusCode).toBe(401);
  });

  it("lista os ativos pela nota, com contagem, motivo e distância", async () => {
    const [a, b] = [await criar(1, 70), await criar(2, 88)];
    await criar(3, 0, {}, { eliminado: true, motivo: "prazo encerrado" });
    await criar(4, 95, {}, { empresa: outraEmpresaId });
    const r = (await get("/editais")).json();
    expect(r.itens.map((i: { id: number }) => i.id)).toEqual([b, a]);
    expect(r).toMatchObject({ total: 2, acimaDoCorte: 2, pagina: 1, config: { corteFicha: 60, limiteAlertaImediato: 80 } });
    expect(r.itens[0]).toMatchObject({ nota: 88, motivo: "Manutenção 2.", tipo: "servico", cidade: "Itabela", uf: "BA", distanciaKm: 0, dispensa: false, fonte: "pncp" });
  });

  it("filtros: modalidade, dispensa, busca, tipo, paginação e prazo", async () => {
    const d = await criar(10, 50, { modalidadeId: 8, objetoCompra: "Recarga de toner" });
    expect((await get("/editais?dispensa=true")).json().itens.map((i: { id: number }) => i.id)).toEqual([d]);
    expect((await get("/editais?modalidade=8")).json().total).toBe(1);
    expect((await get("/editais?busca=toner")).json().total).toBe(1);
    expect((await get("/editais?busca=inexistente")).json().total).toBe(0);
    expect((await get("/editais?tipo=equipamento")).json().total).toBe(0);
    const p = (await get("/editais?tamanho=1&pagina=2&ordem=nota")).json();
    expect(p.itens).toHaveLength(1);
    expect(p.total).toBeGreaterThan(1);
    expect((await get("/editais?tamanho=500")).statusCode).toBe(400);
    expect((await get("/editais?ordem=prazo")).statusCode).toBe(200);
  });

  it("localização: padrão é o raio da empresa; uf, região e raio 0 abrem o resto", async () => {
    const perto = await criar(30, 50, { unidadeOrgao: { ufSigla: "BA", municipioNome: "Porto Seguro", codigoIbge: "2925303" } });
    const longe = await criar(31, 50, { unidadeOrgao: { ufSigla: "SP", municipioNome: "São Paulo", codigoIbge: "3550308" } });
    const ids = async (q: string) => (await get(`/editais?${q}`)).json().itens.map((i: { id: number }) => i.id);
    expect(await ids("tamanho=50")).toContain(perto);
    expect(await ids("tamanho=50")).not.toContain(longe);
    expect(await ids("tamanho=50&raio=0")).toContain(longe);
    expect(await ids("tamanho=50&uf=SP")).toEqual([longe]);
    expect(await ids("tamanho=50&regiao=SE")).toEqual([longe]);
    expect(await ids("tamanho=50&regiao=NE")).toContain(perto);
    expect(await ids("tamanho=50&raio=5")).not.toContain(perto);
    expect((await get("/editais?regiao=XX")).statusCode).toBe(400);
  });

  it("feedback: descartar tira dos ativos e põe nos descartados; serve vai para marcados; desfazer volta", async () => {
    const id = await criar(20, 99);
    const ids = async (aba: string) => (await get(`/editais?aba=${aba}`)).json().itens.map((i: { id: number }) => i.id);
    expect(await ids("ativos")).toContain(id);

    const marcar = (valor: string, c = cookie) => app.inject({ method: "POST", url: `/editais/${id}/feedback`, headers: { cookie: c }, payload: { valor } });
    expect((await marcar("descartado")).statusCode).toBe(204);
    expect(await ids("ativos")).not.toContain(id);
    expect(await ids("descartados")).toContain(id);
    expect((await get(`/editais?aba=descartados`)).json().itens.find((i: { id: number }) => i.id === id).motivo).toMatch(/descartou/);

    await app.inject({ method: "DELETE", url: `/editais/${id}/feedback`, headers: { cookie } });
    expect(await ids("ativos")).toContain(id);

    await marcar("serve");
    expect(await ids("marcados")).toContain(id);
    expect((await marcar("talvez")).statusCode).toBe(400);
    expect((await marcar("serve", cookieB)).statusCode).toBe(404); // edital de outra empresa
  });

  it("descartados mostram o eliminado com o motivo do ranking", async () => {
    const id = await criar(30, 0, {}, { eliminado: true, motivo: "prazo encerrado" });
    const item = (await get("/editais?aba=descartados")).json().itens.find((i: { id: number }) => i.id === id);
    expect(item.motivo).toBe("prazo encerrado");
  });

  it("detalhe traz ranking, classificação, itens, ficha e arquivos; outra empresa não vê", async () => {
    const id = await criar(40, 77);
    await base.db.insert(ficha).values({ editalId: id, nivel: "resumida", dados: { objeto: { valor: "x", arquivo: 1, pagina: 3 } } });
    await base.db.insert(editalArquivo).values({ editalId: id, titulo: "Edital.pdf", tipo: "Edital", chaveArmazenamento: `editais/${id}/1.pdf`, tamanho: 100, paginas: 12 });
    const r = (await get(`/editais/${id}`)).json();
    expect(r.ranking).toMatchObject({ nota: 77, eliminado: false });
    expect(Object.keys(r.ranking.criterios).sort()).toEqual(["encaixe", "prazo"]); // o jsonb não guarda a ordem
    expect(r.classificacao).toMatchObject({ tipo: "servico", cnaes: [{ codigo: "9511-8/00", encaixe: "alto" }] });
    expect(r.ficha.dados.objeto.pagina).toBe(3);
    expect(r.arquivos[0]).toMatchObject({ titulo: "Edital.pdf", guardado: true });
    expect(r.edital.bruto).toBeUndefined();
    expect((await get(`/editais/${id}`, cookieB)).statusCode).toBe(404);
    expect((await get("/editais/999999")).statusCode).toBe(404);
  });

  it("serve o PDF do arquivo só para quem tem o edital", async () => {
    const id = await criar(50, 60);
    const [a] = await base.db.insert(editalArquivo).values({ editalId: id, titulo: "x.pdf", chaveArmazenamento: "editais/1/1.pdf" }).returning();
    const ok = await get(`/arquivos/${a!.id}`);
    expect(ok.statusCode).toBe(200);
    expect(ok.headers["content-type"]).toBe("application/pdf");
    expect(ok.body).toContain("%PDF");
    expect((await get(`/arquivos/${a!.id}`, cookieB)).statusCode).toBe(404);
  });

  it("sugestões: lista as pendentes do CNAE, aceita (cria o termo) e recusa; outra empresa não vê", async () => {
    const [c] = await base.db.insert(empresaCnae).values({ empresaId, codigo: "9511-8/00", descricao: "Reparação", tipo: "servico_presencial" }).returning();
    await gravarSugestao(base.db, { empresaCnaeId: c!.id, termo: "ambulancia", tipo: "excluir", evidencias: 4 });
    await gravarSugestao(base.db, { empresaCnaeId: c!.id, termo: "pneus", tipo: "excluir", evidencias: 3 });
    const lista = (await get(`/cnaes/${c!.id}/sugestoes`)).json();
    expect(lista).toMatchObject([{ termo: "ambulancia", evidencias: 4 }, { termo: "pneus", evidencias: 3 }]);
    expect((await get(`/cnaes/${c!.id}/sugestoes`, cookieB)).json()).toEqual([]);

    const post = (url: string, ck = cookie) => app.inject({ method: "POST", url, headers: { cookie: ck } });
    expect((await post(`/sugestoes/${lista[0].id}/aceitar`, cookieB)).statusCode).toBe(404);
    expect((await post(`/sugestoes/${lista[0].id}/aceitar`)).statusCode).toBe(204);
    expect((await post(`/sugestoes/${lista[1].id}/recusar`)).statusCode).toBe(204);
    expect((await get(`/cnaes/${c!.id}/sugestoes`)).json()).toEqual([]);
    const termos = (await get(`/cnaes/${c!.id}/termos`)).json();
    expect(termos).toMatchObject([{ termo: "ambulancia", tipo: "excluir", origem: "feedback" }]);
    expect((await post("/sugestoes/999999/aceitar")).statusCode).toBe(404);
  });

  it("saúde mostra, por dia, quantos dos 10 primeiros foram 'serve' e 'não serve'", async () => {
    const ids = [await criar(60, 90), await criar(61, 80), await criar(62, 70)];
    const marcar = (id: number, valor: string) => app.inject({ method: "POST", url: `/editais/${id}/feedback`, headers: { cookie }, payload: { valor } });
    await marcar(ids[0]!, "serve");
    await marcar(ids[1]!, "nao_serve");
    const hoje = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bahia" }).format(new Date());
    const dia = (await get("/painel/saude")).json().relevanciaTopo.find((d: { dia: string }) => d.dia === hoje);
    expect(dia.serve).toBeGreaterThanOrEqual(1);
    expect(dia.nao_serve).toBeGreaterThanOrEqual(1);
  });

  it("saúde traz coletas, diários, custo e alertas do sistema", async () => {
    await base.db.execute(`insert into execucao_coleta (fonte, tipo_job, paginas, novos, atualizados, sucesso, duracao_ms) values ('pncp', 'publicadas', 3, 10, 2, true, 1200)` as never);
    await base.db.execute(`insert into chamada_ia (empresa_id, finalidade, modelo, custo_usd, sucesso) values (${empresaId}, 'classificacao', 'm', 0.5, true)` as never);
    const r = (await get("/painel/saude")).json();
    expect(r.coletas[0]).toMatchObject({ fonte: "pncp", novos: 10, sucesso: true });
    expect(Number(r.custo.hojeUsd)).toBeCloseTo(0.5);
    expect(Number(r.custo.mesUsd)).toBeGreaterThanOrEqual(0.5);
    expect(r.custo.porDia.length).toBeGreaterThan(0);
    expect(r).toHaveProperty("diarios");
    expect(r).toHaveProperty("alertasSistema");
  });
});
