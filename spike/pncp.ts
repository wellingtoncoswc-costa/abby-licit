/**
 * Cliente mínimo da API de consultas do PNCP, com paginação, pausa entre páginas e
 * nova tentativa com espera crescente. A API é pública e não pede chave.
 */
import type { Contratacao, PaginaPncp } from "./tipos.js";

export const PNCP_BASE = "https://pncp.gov.br/api/consulta";

export type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  status: number;
  ok: boolean;
  text(): Promise<string>;
}>;

export interface OpcoesCliente {
  base?: string;
  fetch?: FetchLike;
  dormir?: (ms: number) => Promise<void>;
  /** Pausa entre páginas, em milissegundos. */
  pausaMs?: number;
  /** Tentativas por página antes de desistir. */
  tentativas?: number;
  /** Espera da primeira nova tentativa; dobra a cada falha. */
  esperaInicialMs?: number;
  tamanhoPagina?: number;
  /** Tempo máximo de uma requisição. */
  timeoutMs?: number;
  log?: (msg: string) => void;
}

export interface FalhaPagina {
  url: string;
  status: number | null;
  erro: string;
  tentativas: number;
}

export interface ResultadoColeta {
  registros: Contratacao[];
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
function valeTentarDeNovo(status: number | null): boolean {
  return status === null || status === 429 || status >= 500;
}

export class ClientePncp {
  private readonly base: string;
  private readonly fetch: FetchLike;
  private readonly dormir: (ms: number) => Promise<void>;
  private readonly pausaMs: number;
  private readonly tentativas: number;
  private readonly esperaInicialMs: number;
  private readonly timeoutMs: number;
  private readonly log: (msg: string) => void;
  tamanhoPagina: number;

  constructor(op: OpcoesCliente = {}) {
    this.base = op.base ?? PNCP_BASE;
    this.fetch = op.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.dormir = op.dormir ?? dormirPadrao;
    this.pausaMs = op.pausaMs ?? 300;
    this.tentativas = op.tentativas ?? 5;
    this.esperaInicialMs = op.esperaInicialMs ?? 2000;
    this.tamanhoPagina = op.tamanhoPagina ?? 500;
    this.timeoutMs = op.timeoutMs ?? 60_000;
    this.log = op.log ?? (() => {});
  }

  /**
   * Busca uma página com novas tentativas. Devolve null quando a API responde 204
   * (sem conteúdo), que ela usa para consultas vazias.
   */
  async pagina(caminho: string, params: Record<string, string | number>, contador: { novasTentativas: number }) {
    const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    const url = `${this.base}${caminho}?${qs.toString()}`;
    let espera = this.esperaInicialMs;
    let ultimo: { status: number | null; erro: string } = { status: null, erro: "" };

    for (let t = 1; t <= this.tentativas; t++) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
        let resp;
        try {
          resp = await this.fetch(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
        } finally {
          clearTimeout(timer);
        }
        if (resp.status === 204) return { url, pagina: null as PaginaPncp<Contratacao> | null };
        const corpo = await resp.text();
        if (!resp.ok) throw new ErroHttp(resp.status, corpo);
        return { url, pagina: JSON.parse(corpo) as PaginaPncp<Contratacao> };
      } catch (e) {
        const status = e instanceof ErroHttp ? e.status : null;
        ultimo = { status, erro: e instanceof Error ? e.message : String(e) };
        if (!valeTentarDeNovo(status) || t === this.tentativas) {
          throw Object.assign(new Error(ultimo.erro), { status, url, tentativas: t });
        }
        contador.novasTentativas++;
        this.log(`  falha (${ultimo.erro.slice(0, 80)}); nova tentativa ${t + 1} em ${espera} ms`);
        await this.dormir(espera);
        espera *= 2;
      }
    }
    throw new Error("inalcançável");
  }

  /**
   * Lê todas as páginas de uma consulta. Uma página que falha depois de todas as
   * tentativas entra em `falhas` e a coleta segue para a próxima.
   *
   * Se a API recusar o tamanho de página (HTTP 400 na primeira página), tenta de novo
   * com 50, que é o tamanho aceito por versões mais restritas da API.
   */
  async todasPaginas(caminho: string, params: Record<string, string | number>): Promise<ResultadoColeta> {
    const inicio = Date.now();
    const registros: Contratacao[] = [];
    const falhas: FalhaPagina[] = [];
    const contador = { novasTentativas: 0 };
    let paginasLidas = 0;
    let totalInformado = 0;
    let totalPaginas = 1;

    for (let p = 1; p <= totalPaginas; p++) {
      if (p > 1) await this.dormir(this.pausaMs);
      try {
        const { pagina } = await this.pagina(caminho, { ...params, pagina: p, tamanhoPagina: this.tamanhoPagina }, contador);
        paginasLidas++;
        if (!pagina) break;
        registros.push(...(pagina.data ?? []));
        totalInformado = pagina.totalRegistros ?? totalInformado;
        totalPaginas = pagina.totalPaginas ?? totalPaginas;
      } catch (e) {
        const err = e as Error & { status?: number | null; url?: string; tentativas?: number };
        if (p === 1 && err.status === 400 && this.tamanhoPagina > 50) {
          this.log(`  a API recusou tamanhoPagina=${this.tamanhoPagina}; usando 50`);
          this.tamanhoPagina = 50;
          p = 0;
          continue;
        }
        falhas.push({ url: err.url ?? caminho, status: err.status ?? null, erro: err.message, tentativas: err.tentativas ?? 0 });
        // Sem a primeira página não sabemos quantas há; não adianta seguir.
        if (p === 1) break;
      }
    }

    return {
      registros,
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
}
