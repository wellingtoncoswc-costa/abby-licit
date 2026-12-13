/**
 * Spike da etapa de volume e custo: coleta 7 dias de contratações no PNCP, aplica o
 * filtro por termos dos CNAEs de exemplo e projeta o custo da triagem pela IA.
 *
 * Uso:  npm run spike -- [opções]
 *   --dias N             dias da janela (padrão 7)
 *   --ate AAAA-MM-DD     último dia da janela (padrão: ontem)
 *   --modalidades 4,6,8,12
 *   --tamanho-pagina N   padrão 500 (cai para 50 sozinho se a API recusar)
 *   --saida DIR          pasta dos resultados (padrão dados/spike-<data>)
 *   --entrada ARQ        reaproveita um coleta.json salvo, sem chamar o PNCP
 *   --amostra N          editais usados para medir tokens (padrão 300)
 *   --classificar        faz chamadas reais ao Claude com a amostra (pede credencial e gasta)
 *   --comparar N         também classifica N editais com o modelo maior (padrão 25)
 *   --cambio X           mostra o custo mensal em reais com esse câmbio
 *   --sem-propostas      pula a consulta de propostas em aberto
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { ClientePncp, type FetchLike } from "./pncp.js";
import { deduplicar, mediaPorDia, mediaPorDiaUtil, nomeModalidade, resumir } from "./analise.js";
import { passaNoFiltro, naRegiao } from "./termos.js";
import { PRECOS, projetar, type MedidaTokens } from "./custo.js";
import {
  classificarMaior,
  classificarMenor,
  concordancia,
  contarTokensAmostra,
  estimarTokensAmostra,
  medirTokens,
  type ResultadoClassificacao,
} from "./classificador.js";
import { gerarRelatorio, type DadosRelatorio, type ExecucaoModalidade } from "./relatorio.js";
import type { Contratacao } from "./tipos.js";

export interface OpcoesSpike {
  dias: number;
  ate: Date;
  modalidades: number[];
  tamanhoPagina: number;
  amostra: number;
  classificar: boolean;
  comparar: number;
  cambio?: number;
  propostas: boolean;
  hoje: Date;
  fetch?: FetchLike;
  dormir?: (ms: number) => Promise<void>;
  /** Cliente da API do Claude; null força a estimativa por tamanho de texto. */
  claude?: Anthropic | null;
  entrada?: ColetaSalva;
  log?: (msg: string) => void;
}

export interface ColetaSalva {
  janela: { inicio: string; fim: string; dias: number };
  execucoes: ExecucaoModalidade[];
  publicadas: Contratacao[];
  propostas: Contratacao[];
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Amostra reproduzível: embaralha com semente fixa e pega os primeiros N. */
export function amostrar<T>(lista: T[], n: number, semente = 42): T[] {
  const a = [...lista];
  let s = semente >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.slice(0, n);
}

export async function coletar(op: OpcoesSpike): Promise<ColetaSalva> {
  const log = op.log ?? (() => {});
  const fim = op.ate;
  const inicio = new Date(fim.getTime() - (op.dias - 1) * 86_400_000);
  const cliente = new ClientePncp({ fetch: op.fetch, dormir: op.dormir, tamanhoPagina: op.tamanhoPagina, log });
  const execucoes: ExecucaoModalidade[] = [];
  const publicadas: Contratacao[] = [];
  const propostas: Contratacao[] = [];

  for (const m of op.modalidades) {
    log(`Publicadas, modalidade ${nomeModalidade(m)}, ${iso(inicio)} a ${iso(fim)}...`);
    const r = await cliente.publicadas(inicio, fim, m);
    const { registros, ...resto } = r;
    publicadas.push(...registros);
    execucoes.push({ consulta: "publicadas", modalidade: nomeModalidade(m), resultado: { ...resto, recebidos: registros.length } });
    log(`  ${registros.length} registros em ${r.paginasLidas} páginas (${(r.duracaoMs / 1000).toFixed(1)} s)`);
  }

  if (op.propostas) {
    for (const m of op.modalidades) {
      log(`Propostas em aberto até ${iso(op.hoje)}, modalidade ${nomeModalidade(m)}...`);
      const r = await cliente.propostasAbertas(op.hoje, m);
      const { registros, ...resto } = r;
      propostas.push(...registros);
      execucoes.push({ consulta: "propostas", modalidade: nomeModalidade(m), resultado: { ...resto, recebidos: registros.length } });
      log(`  ${registros.length} registros`);
    }
  }

  return { janela: { inicio: iso(inicio), fim: iso(fim), dias: op.dias }, execucoes, publicadas, propostas };
}

export interface ResultadoSpike {
  coleta: ColetaSalva;
  dados: DadosRelatorio;
  relatorio: string;
  classificacoes: ResultadoClassificacao[];
}

export async function executarSpike(op: OpcoesSpike): Promise<ResultadoSpike> {
  const log = op.log ?? (() => {});
  const coleta = op.entrada ?? (await coletar(op));
  const publicadas = deduplicar(coleta.publicadas);
  const observacoes: string[] = [];
  if (publicadas.length < coleta.publicadas.length) {
    observacoes.push(`${coleta.publicadas.length - publicadas.length} registros repetidos entre páginas foram descartados.`);
  }

  const { resumo, passaram } = resumir(publicadas);

  // Propostas em aberto
  let propostasInfo: DadosRelatorio["propostas"];
  if (coleta.propostas.length || coleta.execucoes.some((e) => e.consulta === "propostas")) {
    const abertas = deduplicar(coleta.propostas);
    const porModalidade: Record<string, number> = {};
    let pass = 0;
    let disp = 0;
    let reg = 0;
    for (const c of abertas) {
      const k = nomeModalidade(c.modalidadeId ?? 0);
      porModalidade[k] = (porModalidade[k] ?? 0) + 1;
      if (naRegiao(c)) reg++;
      if (passaNoFiltro(c).passou) {
        pass++;
        if (c.modalidadeId === 8) disp++;
      }
    }
    propostasInfo = { total: abertas.length, porModalidade, passaram: pass, naRegiao: reg, dispensasQuePassaram: disp };
  }

  // Tokens: medidos (chamada real) > contados (endpoint de contagem) > estimados.
  const amostra = amostrar(passaram, op.amostra);
  let tokens: MedidaTokens = estimarTokensAmostra(amostra);
  const classificacoes: ResultadoClassificacao[] = [];
  let comparacao: DadosRelatorio["comparacao"];
  let recusas = 0;
  let errosIA = 0;

  if (op.claude && amostra.length) {
    if (op.classificar) {
      log(`Classificando ${amostra.length} editais com ${PRECOS.menor.nome}...`);
      const menor: ResultadoClassificacao[] = [];
      for (const c of amostra) menor.push(await classificarMenor(op.claude, PRECOS.menor.id, c));
      classificacoes.push(...menor);
      const medido = medirTokens(menor);
      if (medido) tokens = medido;
      const sub = menor.filter((r) => r.classificacao).slice(0, op.comparar);
      if (sub.length) {
        log(`Classificando ${sub.length} editais com ${PRECOS.maior.nome} para comparar...`);
        const porId = new Map(amostra.map((c) => [c.numeroControlePNCP, c]));
        const maior: ResultadoClassificacao[] = [];
        for (const r of sub) maior.push(await classificarMaior(op.claude, PRECOS.maior.id, porId.get(r.numeroControlePNCP)!));
        classificacoes.push(...maior);
        comparacao = concordancia(menor, maior);
      }
      recusas = classificacoes.filter((r) => r.recusado).length;
      errosIA = classificacoes.filter((r) => r.erro).length;
      if (errosIA) observacoes.push(`Primeiro erro da IA: ${classificacoes.find((r) => r.erro)?.erro?.slice(0, 200)}`);
    } else {
      try {
        log(`Contando tokens de ${amostra.length} editais (endpoint gratuito)...`);
        tokens = await contarTokensAmostra(op.claude, PRECOS.menor.id, amostra);
      } catch (e) {
        observacoes.push(`A contagem de tokens falhou (${e instanceof Error ? e.message.slice(0, 120) : e}); os tokens foram estimados pelo tamanho do texto.`);
      }
    }
  } else if (!op.claude) {
    observacoes.push("Sem credencial da API do Claude: os tokens foram estimados pelo tamanho do texto. Rode de novo depois de `ant auth login` (ou com ANTHROPIC_API_KEY) para contar os tokens de verdade.");
  }

  const porDiaUtil = mediaPorDiaUtil(resumo, resumo.filtro.porDia);
  const porDiaCorrido = mediaPorDia(resumo.filtro.passaram, coleta.janela.dias);
  const projecoes = [PRECOS.menor, PRECOS.medio, PRECOS.maior].map((m) => {
    const p = projetar(porDiaUtil, tokens, m);
    // O mês usa a média de todos os dias da janela, para não contar fim de semana como dia útil.
    const mes = projetar(porDiaCorrido, tokens, m);
    return { ...p, custoPorMes: mes.custoPorMes, custoPorMesLote: mes.custoPorMesLote };
  });

  const dados: DadosRelatorio = {
    geradoEm: new Date().toISOString(),
    janela: coleta.janela,
    execucoes: coleta.execucoes,
    resumo,
    propostas: propostasInfo,
    tokens,
    projecoes,
    cambio: op.cambio,
    comparacao,
    recusas,
    errosIA,
    observacoes,
  };
  return { coleta, dados, relatorio: gerarRelatorio(dados), classificacoes };
}

function ontem(hoje: Date): Date {
  const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()));
  return new Date(d.getTime() - 86_400_000);
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      dias: { type: "string", default: "7" },
      ate: { type: "string" },
      modalidades: { type: "string", default: "4,6,8,12" },
      "tamanho-pagina": { type: "string", default: "500" },
      saida: { type: "string" },
      entrada: { type: "string" },
      amostra: { type: "string", default: "300" },
      classificar: { type: "boolean", default: false },
      comparar: { type: "string", default: "25" },
      cambio: { type: "string" },
      "sem-propostas": { type: "boolean", default: false },
    },
  });
  if (values.help) {
    const doc = (await readFile(fileURLToPath(import.meta.url), "utf8")).match(/^\/\*\*([\s\S]*?)\*\//);
    console.log(doc?.[1]?.replace(/^ \* ?/gm, "").trim());
    return;
  }

  const hoje = new Date();
  const ate = values.ate ? new Date(`${values.ate}T00:00:00Z`) : ontem(hoje);
  const saida = values.saida ?? path.join("dados", `spike-${iso(hoje)}`);
  await mkdir(saida, { recursive: true });

  let claude: Anthropic | null;
  try {
    claude = new Anthropic();
  } catch {
    claude = null;
  }

  const entrada = values.entrada ? (JSON.parse(await readFile(values.entrada, "utf8")) as ColetaSalva) : undefined;
  const res = await executarSpike({
    dias: Number(values.dias),
    ate,
    modalidades: values.modalidades!.split(",").map(Number),
    tamanhoPagina: Number(values["tamanho-pagina"]),
    amostra: Number(values.amostra),
    classificar: values.classificar!,
    comparar: Number(values.comparar),
    cambio: values.cambio ? Number(values.cambio) : undefined,
    propostas: !values["sem-propostas"],
    hoje,
    // A contagem de tokens é tentada mesmo sem variável de ambiente (pode haver perfil do
    // `ant auth login`); se falhar, o spike cai na estimativa e avisa no relatório.
    claude,
    entrada,
    log: (m) => console.log(m),
  });

  if (!entrada) await writeFile(path.join(saida, "coleta.json"), JSON.stringify(res.coleta));
  await writeFile(path.join(saida, "resumo.json"), JSON.stringify(res.dados, null, 2));
  await writeFile(path.join(saida, "relatorio.md"), res.relatorio);
  if (res.classificacoes.length) await writeFile(path.join(saida, "classificacoes.json"), JSON.stringify(res.classificacoes, null, 2));
  console.log(`\nResultados em ${saida}/ (relatorio.md, resumo.json${entrada ? "" : ", coleta.json"}).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
