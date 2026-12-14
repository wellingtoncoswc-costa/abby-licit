import { createHash } from "node:crypto";
import {
  acharPar,
  coletorDoFormato,
  chamar,
  classificarOrgao,
  diasUteisAte,
  esquemaAviso,
  extrairPdf,
  leitorDoFormato,
  MODALIDADE_DIARIO,
  montarEntradaAviso,
  normalizar,
  recortarAtos,
  SISTEMA_AVISO,
  type Armazenamento,
  type AvisoDiario,
  type ColetorEstruturado,
  type Ato,
  type DepsIa,
  type Edicao,
  type OpcoesExtracao,
} from "@abby-licit/core";
import {
  alertarFonte,
  atualizarFonte,
  candidatosPncp,
  edicaoExiste,
  fontesAtivas,
  fonteComContexto,
  marcarEdicaoProcessada,
  salvarEdicao,
  upsertEdital,
  vincularEdital,
  type Db,
} from "@abby-licit/db";

const DIA_MS = 86_400_000;
const PRIMEIRA_LEITURA_DIAS = 7;

export interface DepsDiario {
  db: Db;
  /** Nulo sem chave da IA: só as fontes em API funcionam, as de PDF falham com aviso. */
  ia: DepsIa | null;
  /** `IA_MODELO_TRIAGEM`: ler um aviso curto não pede o modelo de leitura. */
  modelo: string;
  armazenamento: Armazenamento;
  /** Só os editais que não achou par no PNCP entram na triagem. */
  enfileirarTriagem: (itens: { editalId: number; hash: string }[]) => Promise<void>;
  opcoesPdf?: Partial<OpcoesExtracao>;
  log?: (msg: string) => void;
  agora?: () => Date;
}

export interface ResultadoFonte {
  edicoes: number;
  avisos: number;
  vinculados: number;
  falhou?: string;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** "R$ 45.000,00" → "45000.00"; nulo se não for número. */
export function parseDinheiro(s: string | null): string | null {
  const n = Number(s?.replace(/[^\d,]/g, "").replace(",", "."));
  return s && Number.isFinite(n) && n > 0 ? n.toFixed(2) : null;
}

type Contexto = NonNullable<Awaited<ReturnType<typeof fonteComContexto>>>;

interface EditalDeFonte {
  chaveFonte: string;
  hashConteudo: string;
  numeroProcesso: string | null;
  modalidade: number | null;
  objeto: string;
  informacaoComplementar: string | null;
  valorEstimado: string | null;
  dataPublicacao: Date | null;
  dataAbertura: Date | null;
  linkPortal: string | null;
  bruto: unknown;
  /** Nome do órgão como a fonte o diz, ou nulo (vale "Prefeitura de <cidade>"). */
  orgao: string | null;
}

/** Grava o edital de uma fonte que não é o PNCP; sem par no PNCP, enfileira a triagem. Nulo se nada mudou. */
async function gravarEdital(deps: DepsDiario, c: Contexto, e: EditalDeFonte) {
  const { db } = deps;
  const { f } = c;
  const razaoSocial = e.orgao ?? `Prefeitura de ${c.cidade ?? "município"}`;
  const { id, resultado } = await upsertEdital(
    db,
    {
      fonte: "diario",
      chaveFonte: e.chaveFonte,
      numeroProcesso: e.numeroProcesso,
      modalidade: e.modalidade,
      objeto: e.objeto,
      informacaoComplementar: e.informacaoComplementar,
      valorEstimado: e.valorEstimado,
      dataPublicacao: e.dataPublicacao,
      dataAbertura: e.dataAbertura,
      // ponytail: a fonte só traz a abertura; vale como prazo até a ficha (T13) achar o encerramento.
      dataEncerramento: e.dataAbertura,
      linkPortal: e.linkPortal,
      municipioIbge: f.municipioIbge,
      uf: c.uf,
      hashConteudo: e.hashConteudo,
      bruto: e.bruto,
    },
    {
      // Estas fontes não trazem CNPJ: o órgão é identificado por município e nome.
      cnpj: `diario:${f.municipioIbge}:${normalizar(razaoSocial).replaceAll(" ", "-")}`,
      razaoSocial,
      esfera: "M",
      tipo: classificarOrgao({ esfera: "M", poder: null, razaoSocial }),
      municipioIbge: f.municipioIbge,
      uf: c.uf,
    },
  );
  if (resultado === "igual") return null;
  const par = f.municipioIbge
    ? acharPar({ orgao: e.orgao, numeroProcesso: e.numeroProcesso, objeto: e.objeto, dataAbertura: e.dataAbertura }, await candidatosPncp(db, f.municipioIbge))
    : null;
  if (par) {
    await vincularEdital(db, id, par);
    return "vinculado" as const;
  }
  await deps.enfileirarTriagem([{ editalId: id, hash: e.hashConteudo }]);
  return "novo" as const;
}

/** Aviso lido de um ato do diário pela IA. */
function gravarAviso(deps: DepsDiario, c: Contexto, edicao: Edicao, ato: Ato, aviso: AvisoDiario) {
  const abertura = aviso.data_abertura ? new Date(aviso.data_abertura) : null;
  const dataAbertura = abertura && !Number.isNaN(abertura.getTime()) ? abertura : null;
  const valorEstimado = parseDinheiro(aviso.valor);
  return gravarEdital(deps, c, {
    chaveFonte: `${c.f.id}-${edicao.data}-${sha(ato.texto).slice(0, 12)}`,
    hashConteudo: sha(JSON.stringify([aviso.objeto, aviso.numero_processo, dataAbertura, valorEstimado])),
    numeroProcesso: aviso.numero_processo,
    modalidade: aviso.modalidade ? (MODALIDADE_DIARIO[aviso.modalidade] ?? null) : null,
    objeto: aviso.objeto!,
    informacaoComplementar: aviso.onde_obter_edital ? `Edital: ${aviso.onde_obter_edital}` : null,
    valorEstimado,
    dataPublicacao: new Date(`${edicao.data}T12:00:00Z`),
    dataAbertura,
    linkPortal: edicao.url,
    bruto: { aviso, edicao, paginaInicial: ato.paginaInicial, paginaFinal: ato.paginaFinal },
    orgao: aviso.orgao,
  });
}

/** Fonte em API: os editais já vêm prontos, sem PDF nem IA. */
async function processarEstruturado(deps: DepsDiario, c: Contexto, coletor: ColetorEstruturado, agora: Date) {
  const { f } = c;
  if (!f.codigoOrgao) throw new Error("a fonte não tem o código do órgão");
  const { editais, invalidos } = await coletor.coletar({ url: f.url, codigoOrgao: f.codigoOrgao }, agora);
  if (invalidos > 0) deps.log?.(`fonte ${f.id}: ${invalidos} linha(s) inválida(s) ignorada(s)`);
  let novos = 0;
  let vinculados = 0;
  for (const e of editais) {
    const r = await gravarEdital(deps, c, {
      chaveFonte: `${coletor.formato}-${f.codigoOrgao}-${e.chave}`,
      hashConteudo: sha(JSON.stringify([e.objeto, e.numeroProcesso, e.modalidade, e.dataAbertura])),
      numeroProcesso: e.numeroProcesso,
      modalidade: e.modalidade,
      objeto: e.objeto,
      informacaoComplementar: null,
      valorEstimado: null,
      dataPublicacao: e.dataPublicacao,
      dataAbertura: e.dataAbertura,
      linkPortal: coletor.linkPortal(f),
      bruto: e.bruto,
      orgao: null,
    });
    if (r) novos++;
    if (r === "vinculado") vinculados++;
  }
  return { novos, vinculados };
}

async function processarEdicao(deps: DepsDiario, c: Contexto, edicao: Edicao) {
  const { db, armazenamento } = deps;
  if (!deps.ia) throw new Error("sem ANTHROPIC_API_KEY: não dá para ler diário em PDF");
  const leitor = leitorDoFormato(c.f.formato);
  const bytes = await leitor.baixar(edicao);
  await armazenamento.put(`diarios/${c.f.id}/${edicao.data}-${sha(edicao.url).slice(0, 10)}.pdf`, bytes, "application/pdf");
  const { paginas } = await extrairPdf(bytes, deps.opcoesPdf);
  const edicaoId = await salvarEdicao(db, {
    fonteDiarioId: c.f.id,
    data: edicao.data,
    numero: edicao.numero,
    url: edicao.url,
    chaveArmazenamento: `diarios/${c.f.id}/${edicao.data}-${sha(edicao.url).slice(0, 10)}.pdf`,
    textoExtraido: paginas.map((p) => p.texto).join("\f"),
  });
  let avisos = 0;
  let vinculados = 0;
  // Só os atos com cara de licitação vão para a IA.
  for (const ato of recortarAtos(paginas).filter((a) => a.licitacao)) {
    const aviso = await chamar(deps.ia, {
      finalidade: "diario",
      modelo: deps.modelo,
      sistema: SISTEMA_AVISO,
      entrada: montarEntradaAviso(ato.texto, c.cidade),
      schema: esquemaAviso,
      empresaId: c.f.empresaId,
      maxTokens: 1024,
    });
    if (aviso.nao_e_licitacao || !aviso.objeto) continue;
    const r = await gravarAviso(deps, c, edicao, ato, aviso);
    if (r) avisos++;
    if (r === "vinculado") vinculados++;
  }
  await marcarEdicaoProcessada(db, edicaoId);
  return { avisos, vinculados };
}

/** Lê as edições novas de uma fonte; falha seguida ou silêncio longo vira alerta de sistema. */
export async function lerFonte(deps: DepsDiario, fonteId: number): Promise<ResultadoFonte | null> {
  const { db, log = () => {}, agora = () => new Date() } = deps;
  const c = await fonteComContexto(db, fonteId);
  if (!c || !c.f.ativo) return null;
  const { f } = c;
  const r: ResultadoFonte = { edicoes: 0, avisos: 0, vinculados: 0 };
  let ultima = f.ultimaEdicaoEm;
  const coletor = coletorDoFormato(f.formato);
  try {
    if (coletor) {
      const x = await processarEstruturado(deps, c, coletor, agora());
      r.avisos = x.novos;
      r.vinculados = x.vinculados;
      if (x.novos > 0) ultima = agora();
    } else {
      const desde = f.ultimaEdicaoEm ?? new Date(agora().getTime() - PRIMEIRA_LEITURA_DIAS * DIA_MS);
      for (const edicao of await leitorDoFormato(f.formato).listarEdicoes(f, desde)) {
        if (await edicaoExiste(db, f.id, edicao.url)) continue;
        const x = await processarEdicao(deps, c, edicao);
        r.edicoes++;
        r.avisos += x.avisos;
        r.vinculados += x.vinculados;
        const data = new Date(`${edicao.data}T12:00:00Z`);
        if (!ultima || data > ultima) ultima = data;
      }
    }
  } catch (e) {
    const falhas = f.falhasSeguidas + 1;
    await atualizarFonte(db, f.id, { falhasSeguidas: falhas, ultimaEdicaoEm: ultima });
    log(`diário ${f.id} (${f.url}) falhou ${falhas}x: ${(e as Error).message}`);
    if (falhas >= c.falhasMax) await alertarFonte(db, f.empresaId, f.id, "falhas", `O diário ${f.url} falhou ${falhas} vezes seguidas: ${(e as Error).message}`);
    return { ...r, falhou: (e as Error).message };
  }
  await atualizarFonte(db, f.id, { falhasSeguidas: 0, ultimaLeituraEm: agora(), ultimaEdicaoEm: ultima });
  // Uma API que não traz nada novo por dias é normal em cidade pequena; só diário em PDF dispara o alerta de silêncio.
  const diasSemEdicao = diasUteisAte(ultima ?? f.criadoEm, agora());
  if (!coletor && diasSemEdicao >= c.diasSemEdicao) {
    await alertarFonte(db, f.empresaId, f.id, "sem-edicao", `O diário ${f.url} está há ${diasSemEdicao} dias úteis sem edição nova.`);
  }
  return r;
}

export async function lerTodasAsFontes(deps: DepsDiario) {
  const resultados: Record<number, ResultadoFonte | null> = {};
  // Uma fonte por vez: cada leitor já espera entre as requisições ao mesmo site.
  for (const f of await fontesAtivas(deps.db)) resultados[f.id] = await lerFonte(deps, f.id);
  return resultados;
}
