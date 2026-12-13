/**
 * Contagens do spike sobre as contratações coletadas: volume por dia, modalidade e
 * esfera, valor sigiloso, objeto genérico e passagem no filtro por termos.
 */
import { passaNoFiltro, normalizar, type CnaeTermos, CNAES_EXEMPLO, REGIAO_ITABELA } from "./termos.js";
import { ESFERAS, MODALIDADES, type Contratacao } from "./tipos.js";

/** Objetos que não dizem o que se compra; o filtro por termos não acha nada neles. */
const PADROES_GENERICOS = [
  /^aquisicao de materia(l|is)( permanente| de consumo)?$/,
  /material permanente/,
  /materia(l|is) de consumo/,
  /materia(l|is) diversos/,
  /aquisicao de bens/,
  /aquisicao de equipamentos e materia(l|is) permanente/,
  /^aquisicao de equipamentos$/,
  /^prestacao de servicos$/,
  /^contratacao de empresa$/,
];

export function objetoGenerico(objeto: string): boolean {
  const n = normalizar(objeto);
  return PADROES_GENERICOS.some((re) => re.test(n));
}

/** Valor zero ou marcado como sigiloso: o critério de valor fica desconhecido. */
export function valorSigiloso(c: Contratacao): boolean {
  const sig = normalizar(c.orcamentoSigilosoDescricao ?? "");
  return !c.valorTotalEstimado || (sig !== "" && sig !== "compra sem sigilo");
}

/** Remove duplicatas pela chave do PNCP (uma contratação pode vir em duas consultas). */
export function deduplicar(lista: Contratacao[]): Contratacao[] {
  const vistos = new Map<string, Contratacao>();
  for (const c of lista) vistos.set(c.numeroControlePNCP, c);
  return [...vistos.values()];
}

function inc(m: Record<string, number>, k: string, n = 1) {
  m[k] = (m[k] ?? 0) + n;
}

export interface Resumo {
  total: number;
  dias: string[];
  porDia: Record<string, number>;
  porModalidade: Record<string, number>;
  porDiaModalidade: Record<string, Record<string, number>>;
  porEsfera: Record<string, number>;
  sigilosos: number;
  genericos: number;
  filtro: {
    passaram: number;
    equipamento: number;
    servicoRegional: number;
    servicoRemoto: number;
    presencialForaDaRegiao: number;
    porCnae: Record<string, number>;
    porModalidade: Record<string, number>;
    porDia: Record<string, number>;
  };
  naRegiaoTotal: number;
}

export function nomeModalidade(id: number): string {
  return MODALIDADES[id] ? `${id} ${MODALIDADES[id]}` : String(id);
}

export function resumir(lista: Contratacao[], cnaes: CnaeTermos[] = CNAES_EXEMPLO, regiao = REGIAO_ITABELA): { resumo: Resumo; passaram: Contratacao[] } {
  const r: Resumo = {
    total: lista.length,
    dias: [],
    porDia: {},
    porModalidade: {},
    porDiaModalidade: {},
    porEsfera: {},
    sigilosos: 0,
    genericos: 0,
    filtro: { passaram: 0, equipamento: 0, servicoRegional: 0, servicoRemoto: 0, presencialForaDaRegiao: 0, porCnae: {}, porModalidade: {}, porDia: {} },
    naRegiaoTotal: 0,
  };
  const passaram: Contratacao[] = [];
  const regiaoNorm = new Set(regiao.municipios.map(normalizar));

  for (const c of lista) {
    const dia = (c.dataPublicacaoPncp ?? "").slice(0, 10) || "sem data";
    const mod = nomeModalidade(c.modalidadeId ?? 0);
    inc(r.porDia, dia);
    inc(r.porModalidade, mod);
    r.porDiaModalidade[dia] ??= {};
    inc(r.porDiaModalidade[dia]!, mod);
    inc(r.porEsfera, ESFERAS[c.orgaoEntidade?.esferaId ?? ""] ?? "Não informada");
    if (valorSigiloso(c)) r.sigilosos++;
    if (objetoGenerico(c.objetoCompra ?? "")) r.genericos++;
    if (c.unidadeOrgao?.ufSigla === regiao.uf && regiaoNorm.has(normalizar(c.unidadeOrgao?.municipioNome ?? ""))) r.naRegiaoTotal++;

    const f = passaNoFiltro(c, cnaes, regiao);
    if (f.presencialForaDaRegiao) r.filtro.presencialForaDaRegiao++;
    if (!f.passou) continue;
    passaram.push(c);
    r.filtro.passaram++;
    if (f.equipamento) r.filtro.equipamento++;
    if (f.servicoRegional) r.filtro.servicoRegional++;
    if (f.servicoRemoto) r.filtro.servicoRemoto++;
    for (const cod of f.cnaes) inc(r.filtro.porCnae, cod);
    inc(r.filtro.porModalidade, mod);
    inc(r.filtro.porDia, dia);
  }
  r.dias = Object.keys(r.porDia).sort();
  return { resumo: r, passaram };
}

/** Média por dia corrido da janela (dias sem publicação contam como zero). */
export function mediaPorDia(valor: number, diasJanela: number): number {
  return valor / Math.max(diasJanela, 1);
}

/** Média por dia útil: ignora sábados e domingos, que puxam a média para baixo. */
export function mediaPorDiaUtil(r: Resumo, porDia: Record<string, number>): number {
  const uteis = r.dias.filter((d) => {
    const dt = new Date(`${d}T12:00:00Z`);
    const dow = dt.getUTCDay();
    return !Number.isNaN(dow) && dow !== 0 && dow !== 6;
  });
  if (!uteis.length) return 0;
  return uteis.reduce((s, d) => s + (porDia[d] ?? 0), 0) / uteis.length;
}
