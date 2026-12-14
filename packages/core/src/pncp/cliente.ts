/**
 * Cliente da API do PNCP: consultas de contratações (paginadas), itens, arquivos e download.
 * Segue as regras do CLAUDE.md: pausa entre páginas, nova tentativa com espera crescente em
 * 429 e 5xx, timeout por requisição e nenhuma página da mesma consulta em paralelo.
 */
import type { z } from "zod";
import { arquivoSchema, contratacaoSchema, itemSchema, paginaSchema } from "./schemas.js";
import type { ArquivoPncp, Contratacao, ItemPncp } from "./tipos.js";

/** Consultas de contratações publicadas e propostas em aberto. */
export const PNCP_BASE = "https://pncp.gov.br/api/consulta";
/** Itens e arquivos de uma contratação (em /api/consulta esses dois respondem 403). */
export const PNCP_BASE_API = "https://pncp.gov.br/api/pncp";

export interface RespostaLike {
  status: number;
  ok: boolean;
  text(): Promise<string>;
  body?: ReadableStream<Uint8Array> | null;
  headers?: { get(nome: string): string | null };
}

export type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal; headers?: Record<string, string> },
) => Promise<RespostaLike>;

export interface OpcoesCliente {
  base?: string;
  baseApi?: string;
  fetch?: FetchLike;
  dormir?: (ms: number) => Promise<void>;
  /** Pausa entre páginas, em milissegundos. */
  pausaMs?: number;
  /** Tentativas por requisição antes de desistir. */
  tentativas?: number;
  /** Espera da primeira nova tentativa; dobra a cada falha. */
  esperaInicialMs?: number;
  tamanhoPagina?: number;
  /** Tempo máximo até a resposta chegar (no download, até os cabeçalhos). */
  timeoutMs?: number;
  /** Servidores dos quais `baixarArquivo` aceita baixar. */
  hostsDownload?: string[];
  log?: (msg: string) => void;
}

export interface FalhaPagina {
  url: string;
  status: number | null;
  erro: string;
  tentativas: number;
}

/** Registro que não passou no schema: fica de fora, mas é contado e explicado. */
export interface RegistroInvalido {
  pagina: number;
  indice: number;
  erro: string;
}

export interface ResultadoColeta {
  registros: Contratacao[];
  invalidos: RegistroInvalido[];
  paginasLidas: number;
  totalRegistrosInformado: number;
  falhas: FalhaPagina[];
  novasTentativas: number;
  duracaoMs: number;
  tamanhoPaginaUsado: number;
}

const dormirPadrao = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Formata uma data como AAAAMMDD, o formato que a API pede. */
export function dataPncp(d: Date): string {
  const a = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(d.getUTCDate()).padStart(2, "0");
  return `${a}${m}${dia}`;
}

class ErroHttp extends Error {
  constructor(
    readonly status: number,
    readonly corpo: string,
  ) {
    super(`HTTP ${status}: ${corpo.slice(0, 200)}`);
  }
}

/** Status que valem uma nova tentativa: limite de requisições e falhas do servidor. */
const valeTentarDeNovo = (status: number | null) => status === null || status === 429 || status >= 500;

/** Valida cada elemento da lista; os que falham vão para `invalidos` em vez de derrubar o resto. */
function lerLista<T extends z.ZodType>(dados: unknown[], schema: T, pagina = 1) {
  const validos: z.infer<T>[] = [];
  const invalidos: RegistroInvalido[] = [];
  dados.forEach((d, indice) => {
    const r = schema.safeParse(d);
    if (r.success) validos.push(r.data);
    else invalidos.push({ pagina, indice, erro: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  });
  return { validos, invalidos };
}

export class ClientePncp {
  private readonly base: string;
  private readonly baseApi: string;
  private readonly fetch: FetchLike;
  private readonly dormir: (ms: number) => Promise<void>;
  private readonly pausaMs: number;
  private readonly tentativas: number;
  private readonly esperaInicialMs: number;
  private readonly timeoutMs: number;
  private readonly hostsDownload: string[];
  private readonly log: (msg: string) => void;
  tamanhoPagina: number;

  constructor(op: OpcoesCliente = {}) {
    this.base = op.base ?? PNCP_BASE;
    this.baseApi = op.baseApi ?? PNCP_BASE_API;
    this.fetch = op.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.dormir = op.dormir ?? dormirPadrao;
    this.pausaMs = op.pausaMs ?? 300;
    this.tentativas = op.tentativas ?? 5;
    this.esperaInicialMs = op.esperaInicialMs ?? 2000;
    this.tamanhoPagina = op.tamanhoPagina ?? 50;
    this.timeoutMs = op.timeoutMs ?? 60_000;
    this.hostsDownload = op.hostsDownload ?? ["pncp.gov.br"];
    this.log = op.log ?? (() => {});
  }

  /** GET com timeout e novas tentativas; `ler` roda dentro do prazo e decide o que devolver. */
  private async requisitar<T>(
    url: string,
    contador: { novasTentativas: number },
    ler: (r: RespostaLike) => Promise<T>,
    aceita = "application/json",
  ): Promise<T> {
    let espera = this.esperaInicialMs;
    for (let t = 1; t <= this.tentativas; t++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
      try {
        const resp = await this.fetch(url, { signal: ctrl.signal, headers: { accept: aceita, "user-agent": "abby-licit/0.1" } });
        return await ler(resp);
      } catch (e) {
        const status = e instanceof ErroHttp ? e.status : null;
        const erro = e instanceof Error ? e.message : String(e);
        if (!valeTentarDeNovo(status) || t === this.tentativas) {
          throw Object.assign(new Error(erro), { status, url, tentativas: t });
        }
        contador.novasTentativas++;
        this.log(`  falha (${erro.slice(0, 80)}); nova tentativa ${t + 1} em ${espera} ms`);
        await this.dormir(espera);
        espera *= 2;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error("inalcançável");
  }

  /** JSON de uma URL; null quando a API responde 204 (sem conteúdo). */
  private json(url: string, contador: { novasTentativas: number }): Promise<unknown> {
    return this.requisitar(url, contador, async (resp) => {
      if (resp.status === 204) return null;
      const corpo = await resp.text();
      if (!resp.ok) throw new ErroHttp(resp.status, corpo);
      return JSON.parse(corpo);
    });
  }

  /** Quantas contratações a consulta tem, lendo só a primeira página (para medir cobertura sem baixar tudo). */
  async contar(caminho: string, params: Record<string, string | number>): Promise<number> {
    const qs = new URLSearchParams(Object.entries({ ...params, pagina: 1, tamanhoPagina: 10 }).map(([k, v]) => [k, String(v)]));
    const bruto = await this.json(`${this.base}${caminho}?${qs}`, { novasTentativas: 0 });
    return bruto === null ? 0 : (paginaSchema.parse(bruto).totalRegistros ?? 0);
  }

  /**
   * Lê todas as páginas de uma consulta. Uma página que falha depois de todas as tentativas
   * entra em `falhas` e a coleta segue para a próxima; um registro fora do schema entra em
   * `invalidos`.
   *
   * A API aceita no máximo 50 por página (confirmado em 2026-12-13: 100 e 500 dão HTTP 400). Se ela
   * recusar um tamanho maior (HTTP 400 na primeira página), tenta de novo com 50.
   */
  async todasPaginas(caminho: string, params: Record<string, string | number>): Promise<ResultadoColeta> {
    const inicio = Date.now();
    const registros: Contratacao[] = [];
    const invalidos: RegistroInvalido[] = [];
    const falhas: FalhaPagina[] = [];
    const contador = { novasTentativas: 0 };
    let paginasLidas = 0;
    let totalInformado = 0;
    let totalPaginas = 1;

    for (let p = 1; p <= totalPaginas; p++) {
      if (p > 1) await this.dormir(this.pausaMs);
      // O tamanho vale por requisição: outra consulta do mesmo cliente pode rebaixá-lo enquanto esta espera.
      const tamanho = this.tamanhoPagina;
      const qs = new URLSearchParams(
        Object.entries({ ...params, pagina: p, tamanhoPagina: tamanho }).map(([k, v]) => [k, String(v)]),
      );
      const url = `${this.base}${caminho}?${qs.toString()}`;
      try {
        const bruto = await this.json(url, contador);
        paginasLidas++;
        if (bruto === null) break;
        const pagina = paginaSchema.parse(bruto);
        const lidos = lerLista(pagina.data, contratacaoSchema, p);
        registros.push(...lidos.validos);
        invalidos.push(...lidos.invalidos);
        totalInformado = pagina.totalRegistros ?? totalInformado;
        totalPaginas = pagina.totalPaginas ?? totalPaginas;
      } catch (e) {
        const err = e as Error & { status?: number | null; url?: string; tentativas?: number };
        if (p === 1 && err.status === 400 && tamanho > 50) {
          this.log(`  a API recusou tamanhoPagina=${tamanho}; usando 50`);
          this.tamanhoPagina = 50;
          p = 0;
          continue;
        }
        falhas.push({ url: err.url ?? url, status: err.status ?? null, erro: err.message, tentativas: err.tentativas ?? 0 });
        // Sem a primeira página não sabemos quantas há; não adianta seguir.
        if (p === 1) break;
      }
    }

    return {
      registros,
      invalidos,
      paginasLidas,
      totalRegistrosInformado: totalInformado,
      falhas,
      novasTentativas: contador.novasTentativas,
      duracaoMs: Date.now() - inicio,
      tamanhoPaginaUsado: this.tamanhoPagina,
    };
  }

  /** Contratações publicadas no PNCP numa janela de datas, para uma modalidade. */
  publicadas(dataInicial: Date, dataFinal: Date, modalidade: number) {
    return this.todasPaginas("/v1/contratacoes/publicacao", {
      dataInicial: dataPncp(dataInicial),
      dataFinal: dataPncp(dataFinal),
      codigoModalidadeContratacao: modalidade,
    });
  }

  /** Contratações com recebimento de propostas em aberto até `dataFinal`. */
  propostasAbertas(dataFinal: Date, modalidade: number) {
    return this.todasPaginas("/v1/contratacoes/proposta", {
      dataFinal: dataPncp(dataFinal),
      codigoModalidadeContratacao: modalidade,
    });
  }

  private async lista<T extends z.ZodType>(caminho: string, schema: T) {
    const bruto = await this.json(`${this.baseApi}${caminho}`, { novasTentativas: 0 });
    if (bruto === null) return { validos: [] as z.infer<T>[], invalidos: [] as RegistroInvalido[] };
    if (!Array.isArray(bruto)) throw new Error("A API devolveu algo que não é uma lista.");
    return lerLista(bruto, schema);
  }

  /** Itens de uma contratação (`/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/itens`). */
  async listarItens(cnpj: string, ano: number, sequencial: number) {
    const r = await this.lista(`/v1/orgaos/${cnpj}/compras/${ano}/${sequencial}/itens`, itemSchema);
    return { itens: r.validos as ItemPncp[], invalidos: r.invalidos };
  }

  /** Arquivos (edital, termo de referência…) de uma contratação, sem os que o órgão desativou. */
  async listarArquivos(cnpj: string, ano: number, sequencial: number) {
    const r = await this.lista(`/v1/orgaos/${cnpj}/compras/${ano}/${sequencial}/arquivos`, arquivoSchema);
    return { arquivos: (r.validos as ArquivoPncp[]).filter((a) => a.statusAtivo !== false), invalidos: r.invalidos };
  }

  /** Abre o download como stream, para gravar sem carregar o arquivo inteiro na memória. */
  async baixarArquivo(url: string): Promise<{ corpo: ReadableStream<Uint8Array>; tipo: string | null; tamanho: number | null }> {
    const alvo = new URL(url);
    if (alvo.protocol !== "https:" || !this.hostsDownload.includes(alvo.hostname)) {
      throw new Error(`Download recusado: ${alvo.hostname} não está entre os servidores permitidos.`);
    }
    return this.requisitar(
      url,
      { novasTentativas: 0 },
      async (resp) => {
        if (!resp.ok) throw new ErroHttp(resp.status, await resp.text());
        if (!resp.body) throw new Error("A resposta não trouxe conteúdo.");
        const tam = resp.headers?.get("content-length");
        return { corpo: resp.body, tipo: resp.headers?.get("content-type") ?? null, tamanho: tam ? Number(tam) : null };
      },
      "*/*",
    );
  }
}
