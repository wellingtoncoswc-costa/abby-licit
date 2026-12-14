import { z } from "zod";
import type { ColetorEstruturado, EditalEstruturado } from "../leitor.js";

const BASE = "https://api.imap.org.br";
const USER_AGENT = "AbbyLicit/0.1 (coleta de licitações públicas)";
const TENTATIVAS = 3;
const ESPERA_BASE_MS = 2000;
/** Pausa entre as duas chamadas de uma rodada: o portal avisa que limita as requisições por minuto. */
const PAUSA_MS = 3000;
const TIMEOUT_MS = 30_000;
/** Só interessa o que foi cadastrado há pouco ou ainda vai ter sessão; a API devolve o histórico desde 2020. */
const JANELA_CADASTRO_DIAS = 90;
const DIA_MS = 86_400_000;
const EM_ANDAMENTO = "Em Andamento";

const texto = z.string().nullish();
const linha = z.looseObject({
  detalhes: z.string().min(1),
  numeroLicitacao: texto,
  numeroProcesso: texto,
  dataLicitacao: texto,
  dat_ini_lic: texto,
  objeto: z.string().min(1),
  modalidade: texto,
  status: texto,
  tabela: z.number().nullish(),
});
type Linha = z.infer<typeof linha>;

/** Modalidade da IMAP para o código do PNCP; "Tomada de Preço", "Convite" e "Chamada Pública" não têm equivalente. */
export function modalidadePncp(modalidade: string | null | undefined, objeto: string): number | null {
  const m = (modalidade ?? "").toLowerCase();
  if (m.startsWith("pregão eletrônico")) return 6;
  if (m.startsWith("pregão presencial")) return 7;
  // Concorrência eletrônica roda numa plataforma; o portal marca isso no objeto.
  if (m.startsWith("concorrência")) return /^\s*\[licitanet\]/i.test(objeto) ? 4 : 5;
  if (m.startsWith("credenciamento")) return 12;
  if (m.startsWith("dispensa")) return 8;
  if (m.startsWith("inexigibilidade")) return 9;
  return null;
}

/** A API manda data e hora de Brasília sem fuso ("2026-12-10T09:00:00"). */
function dataDeBahia(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s.length === 10 ? `${s}T00:00:00` : s.slice(0, 19)}-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function paraEdital(l: Linha, tipo: "licitacao" | "contratacao-direta"): EditalEstruturado {
  return {
    chave: `${tipo}-${l.detalhes}`,
    numeroProcesso: l.numeroLicitacao?.trim() || l.numeroProcesso?.trim() || null,
    modalidade: modalidadePncp(l.modalidade, l.objeto),
    objeto: l.objeto.trim(),
    dataPublicacao: dataDeBahia(l.dat_ini_lic),
    dataAbertura: dataDeBahia(l.dataLicitacao),
    bruto: { tipo, ...l },
  };
}

/** Licitações: uma linha por contrato assinado, então vale a primeira de cada `detalhes`; só as em andamento e recentes. */
export function licitacoesNovas(linhas: Linha[], agora: Date): EditalEstruturado[] {
  const vistas = new Set<string>();
  const corte = agora.getTime() - JANELA_CADASTRO_DIAS * DIA_MS;
  const r: EditalEstruturado[] = [];
  for (const l of linhas) {
    if (vistas.has(l.detalhes)) continue;
    vistas.add(l.detalhes);
    if (l.status !== EM_ANDAMENTO) continue;
    const cadastro = dataDeBahia(l.dat_ini_lic)?.getTime() ?? 0;
    const sessao = dataDeBahia(l.dataLicitacao)?.getTime() ?? 0;
    if (cadastro >= corte || sessao >= agora.getTime()) r.push(paraEdital(l, "licitacao"));
  }
  return r;
}

/** Dispensas e inexigibilidades: só a linha `tabela: 2` (a `tabela: 4` é um resumo do mesmo processo) e só as em andamento. */
export function contratacoesDiretasNovas(linhas: Linha[]): EditalEstruturado[] {
  const vistas = new Set<string>();
  return linhas
    .filter((l) => l.tabela === 2 && l.status === EM_ANDAMENTO)
    .filter((l) => !vistas.has(l.detalhes) && vistas.add(l.detalhes))
    .map((l) => paraEdital(l, "contratacao-direta"));
}

export interface OpcoesImap {
  fetch?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
  base?: string;
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function criarColetorImap(o: OpcoesImap = {}): ColetorEstruturado {
  const { fetch: buscar = fetch, esperar = dormir, base = BASE } = o;

  /** GET com espera crescente em 429, 5xx e falha de rede; devolve as linhas válidas e quantas vieram inválidas. */
  async function lista(caminho: string, codigoOrgao: string) {
    const url = `${base}${caminho}?cod_orgao_org=${encodeURIComponent(codigoOrgao)}`;
    let ultimo = "sem resposta";
    for (let i = 0; i < TENTATIVAS; i++) {
      try {
        const resp = await buscar(url, { headers: { accept: "application/json", "user-agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (resp.ok) {
          const bruto: unknown = await resp.json();
          if (!Array.isArray(bruto)) throw new Error(`${caminho} devolveu algo que não é uma lista`);
          const validas: Linha[] = [];
          let invalidos = 0;
          for (const x of bruto) {
            const r = linha.safeParse(x);
            if (r.success) validas.push(r.data);
            else invalidos++;
          }
          return { validas, invalidos };
        }
        ultimo = `HTTP ${resp.status}`;
        if (resp.status !== 429 && resp.status < 500) throw new Error(`${caminho} recusado (${ultimo})`);
      } catch (e) {
        if ((e as Error).message.includes("recusado") || (e as Error).message.includes("não é uma lista")) throw e;
        ultimo = `falha de rede (${(e as Error).name})`;
      }
      await esperar(ESPERA_BASE_MS * 2 ** i);
    }
    throw new Error(`${caminho} falhou depois de ${TENTATIVAS} tentativas (${ultimo})`);
  }

  return {
    formato: "imap-transparencia",
    linkPortal: (fonte) => `${fonte.url.replace(/\/+$/, "")}/editais-licitacoes`,
    async coletar(fonte, agora) {
      // Uma chamada de cada por rodada, em sequência e com pausa.
      const l = await lista("/api/Licitacoes", fonte.codigoOrgao);
      await esperar(PAUSA_MS);
      const c = await lista("/api/ContratacaoDireta", fonte.codigoOrgao);
      return { editais: [...licitacoesNovas(l.validas, agora), ...contratacoesDiretasNovas(c.validas)], invalidos: l.invalidos + c.invalidos };
    },
  };
}
