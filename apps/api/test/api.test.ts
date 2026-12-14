import argon2 from "argon2";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { chamadaIa, empresa, semearMunicipios, usuario, usuarioEmpresa } from "@abby-licit/db";
import { SessoesMemoria } from "../src/auth/sessao.js";
import { criarServidor } from "../src/servidor.js";

const SENHA = "senha-de-teste-123";

// Precisa do Postgres do compose; sem DATABASE_URL_TESTE os testes são pulados.
describe.skipIf(!process.env.DATABASE_URL_TESTE)("api", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let app: Awaited<ReturnType<typeof criarServidor>>;
  const opcoes = () => ({
    db: base.db,
    sessoes: new SessoesMemoria(),
    segredo: "s".repeat(32),
    webOrigem: "http://localhost:5173",
  });

  async function novoUsuario(email: string, razao: string) {
    const [e] = await base.db.insert(empresa).values({ razaoSocial: razao, porte: "ME" }).returning();
    const [u] = await base.db
      .insert(usuario)
      .values({ email, nome: email, senhaHash: await argon2.hash(SENHA) })
      .returning();
    await base.db.insert(usuarioEmpresa).values({ usuarioId: u!.id, empresaId: e!.id });
    return { empresaId: e!.id };
  }

  async function entrar(a: typeof app, email: string) {
    const r = await a.inject({ method: "POST", url: "/auth/login", payload: { email, senha: SENHA } });
    expect(r.statusCode).toBe(200);
    const c = r.cookies[0]!;
    return { cookie: `${c.name}=${c.value}` };
  }

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    app = await criarServidor({ ...opcoes(), limiteLogin: 1000 });
    await semearMunicipios(base.db);
    await novoUsuario("a@teste.com", "Empresa A");
    await novoUsuario("b@teste.com", "Empresa B");
  });
  afterAll(async () => {
    await app?.close();
    await base?.apagar();
  });

  it("login certo cria sessão httpOnly; /auth/eu e logout funcionam", async () => {
    const r = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "A@teste.com", senha: SENHA },
    });
    expect(r.statusCode).toBe(200);
    expect(r.cookies[0]).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
    const cookie = `${r.cookies[0]!.name}=${r.cookies[0]!.value}`;
    const eu = await app.inject({ method: "GET", url: "/auth/eu", headers: { cookie } });
    expect(eu.json().usuario.email).toBe("a@teste.com");
    await app.inject({ method: "POST", url: "/auth/logout", headers: { cookie } });
    expect((await app.inject({ method: "GET", url: "/auth/eu", headers: { cookie } })).statusCode).toBe(401);
  });

  it("login errado devolve 401 no formato único, sem dizer se o e-mail existe", async () => {
    for (const email of ["a@teste.com", "naoexiste@teste.com"]) {
      const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, senha: "errada" } });
      expect(r.statusCode).toBe(401);
      expect(r.json()).toEqual({
        erro: { codigo: "credenciais_invalidas", mensagem: "E-mail ou senha incorretos." },
      });
    }
  });

  it("limita tentativas de login por IP", async () => {
    const a = await criarServidor({ ...opcoes(), limiteLogin: 3 });
    const tenta = () =>
      a.inject({ method: "POST", url: "/auth/login", payload: { email: "a@teste.com", senha: "x" } });
    for (let i = 0; i < 3; i++) expect((await tenta()).statusCode).toBe(401);
    const r = await tenta();
    expect(r.statusCode).toBe(429);
    expect(r.json().erro.codigo).toBe("muitas_tentativas");
    await a.close();
  });

  it("rota protegida sem sessão ou com cookie adulterado dá 401", async () => {
    expect((await app.inject({ method: "GET", url: "/empresa" })).statusCode).toBe(401);
    const { cookie } = await entrar(app, "a@teste.com");
    const adulterado = cookie.slice(0, -3) + "xxx";
    expect((await app.inject({ method: "GET", url: "/empresa", headers: { cookie: adulterado } })).statusCode).toBe(401);
  });

  it("um usuário não enxerga nem altera dados da empresa do outro", async () => {
    const a = await entrar(app, "a@teste.com");
    const b = await entrar(app, "b@teste.com");
    const criado = await app.inject({
      method: "POST",
      url: "/cnaes",
      headers: a,
      payload: { codigo: "9511-8/00", descricao: "Reparo de computadores", tipo: "servico_presencial" },
    });
    expect(criado.statusCode).toBe(201);
    const cnaeId = criado.json().id;

    const listaB = await app.inject({ method: "GET", url: "/cnaes", headers: b });
    expect(listaB.json()).toEqual([]);
    for (const [method, url] of [
      ["PUT", `/cnaes/${cnaeId}`],
      ["DELETE", `/cnaes/${cnaeId}`],
      ["GET", `/cnaes/${cnaeId}/termos`],
    ] as const) {
      const r = await app.inject({ method, url, headers: b, payload: method === "PUT" ? { descricao: "x" } : undefined });
      expect(r.statusCode, `${method} ${url}`).toBe(404);
    }
    expect((await app.inject({ method: "GET", url: "/empresa", headers: b })).json().razaoSocial).toBe("Empresa B");
  });

  it("termos são normalizados e podem ser apagados", async () => {
    const a = await entrar(app, "a@teste.com");
    const [cnae] = (await app.inject({ method: "GET", url: "/cnaes", headers: a })).json();
    const t = await app.inject({
      method: "POST",
      url: `/cnaes/${cnae.id}/termos`,
      headers: a,
      payload: { termo: "  Manutenção  de Computadores ", tipo: "incluir" },
    });
    expect(t.json().termo).toBe("manutencao de computadores");
    const del = await app.inject({ method: "DELETE", url: `/cnaes/${cnae.id}/termos/${t.json().id}`, headers: a });
    expect(del.statusCode).toBe(204);
  });

  it("configuração: cria padrão, valida pesos de 0 a 100 e salva", async () => {
    const a = await entrar(app, "a@teste.com");
    const padrao = await app.inject({ method: "GET", url: "/configuracao", headers: a });
    expect(padrao.json().pesos.encaixe).toBe(30);

    const pesos = { encaixe: 100, me_epp: 0, distancia: 50, valor: 50, prazo: 10, documentos: 10 };
    const ok = await app.inject({ method: "PUT", url: "/configuracao", headers: a, payload: { pesos } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().pesos.encaixe).toBe(100);

    for (const ruim of [{ ...pesos, encaixe: 101 }, { ...pesos, valor: -1 }, { encaixe: 10 }]) {
      const r = await app.inject({ method: "PUT", url: "/configuracao", headers: a, payload: { pesos: ruim } });
      expect(r.statusCode).toBe(400);
      expect(r.json().erro.codigo).toBe("entrada_invalida");
    }
  });

  it("diários: CRUD só da própria empresa", async () => {
    const a = await entrar(app, "a@teste.com");
    const b = await entrar(app, "b@teste.com");
    const d = await app.inject({ method: "POST", url: "/diarios", headers: a, payload: { url: "https://exemplo.gov.br/diario" } });
    expect(d.statusCode).toBe(201);
    expect((await app.inject({ method: "PUT", url: `/diarios/${d.json().id}`, headers: b, payload: { ativo: false } })).statusCode).toBe(404);
    expect((await app.inject({ method: "PUT", url: `/diarios/${d.json().id}`, headers: a, payload: { ativo: false } })).json().ativo).toBe(false);
    expect((await app.inject({ method: "POST", url: "/diarios", headers: a, payload: { url: "nao-e-url" } })).statusCode).toBe(400);
    const api = await app.inject({ method: "POST", url: "/diarios", headers: a, payload: { url: "https://transparencia.exemplo.gov.br", formato: "imap-transparencia", codigoOrgao: "1686" } });
    expect(api.json()).toMatchObject({ formato: "imap-transparencia", codigoOrgao: "1686" });
  });

  it("/saude responde 200 quando tudo está de pé e 503 quando algo falha", async () => {
    const ok = await criarServidor({ ...opcoes(), verificacoes: { banco: async () => 1 } });
    expect((await ok.inject({ method: "GET", url: "/saude" })).statusCode).toBe(200);
    const mal = await criarServidor({
      ...opcoes(),
      verificacoes: { redis: async () => { throw new Error("fora"); } },
    });
    const r = await mal.inject({ method: "GET", url: "/saude" });
    expect(r.statusCode).toBe(503);
    expect(r.json().redis).toContain("fora");
    await ok.close();
    await mal.close();
  });

  it("municípios: busca sem acento; região conta os do raio; custo soma o dia", async () => {
    const a = await entrar(app, "a@teste.com");
    const achados = await app.inject({ method: "GET", url: "/municipios?busca=eunapol", headers: a });
    expect(achados.json()).toEqual([{ codigoIbge: 2910727, nome: "Eunápolis", uf: "BA" }]);
    expect((await app.inject({ method: "GET", url: "/municipios?busca=e", headers: a })).json()).toEqual([]);

    const perto = await app.inject({ method: "GET", url: "/regiao?municipio=2914653&raio=30", headers: a });
    expect(perto.json().base.nome).toBe("Itabela");
    const longe = await app.inject({ method: "GET", url: "/regiao?municipio=2914653&raio=150", headers: a });
    expect(longe.json().quantidade).toBeGreaterThan(perto.json().quantidade);
    expect(perto.json().quantidade).toBeGreaterThanOrEqual(2); // Itabela e Eunápolis

    const { empresaId } = (await base.db.query.usuarioEmpresa.findFirst({
      where: (t, { eq }) => eq(t.usuarioId, 1),
    }))!;
    expect((await app.inject({ method: "GET", url: "/custo", headers: a })).json()).toEqual({ hojeUsd: "0", mesUsd: "0" });
    await base.db.insert(chamadaIa).values({ empresaId, finalidade: "classificacao", modelo: "m", sucesso: true, custoUsd: "1.25" });
    expect((await app.inject({ method: "GET", url: "/custo", headers: a })).json()).toEqual({ hojeUsd: "1.250000", mesUsd: "1.250000" });
  });
});
