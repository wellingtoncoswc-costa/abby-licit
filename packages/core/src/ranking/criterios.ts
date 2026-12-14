import type { Coordenada } from "../regiao.js";
import { distanciaKm } from "../regiao.js";

/** Nota de 0 a 1 de um critério, com o motivo que a interface mostra. */
export interface Criterio {
  nota: number;
  motivo: string;
  /** O prazo curto pede atenção mesmo com nota boa. */
  alerta?: boolean;
  /** Fora da soma ponderada (serviço remoto não tem distância). */
  ignorado?: boolean;
}

export interface FaixaFrete {
  ateKm: number;
  nota: number;
}

const DIA_MS = 86_400_000;
const BAHIA_MS = 3 * 3_600_000; // UTC-3 fixo, sem horário de verão desde 2019
const NOTA_ENCAIXE: Record<string, number> = { alto: 1, medio: 0.6, baixo: 0.3 };
const DISPENSA = 8;
const DIAS_UTEIS_CHEIO = 10;
const DIAS_UTEIS_CHEIO_DISPENSA = 3;
const DIAS_UTEIS_ALERTA = 3;

const limitar = (n: number) => Math.min(1, Math.max(0, n));
const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

/** Dias úteis (seg a sex, sem feriados) entre `de` e `ate`, contando o dia de `ate`. */
export function diasUteisAte(de: Date, ate: Date): number {
  if (ate <= de) return 0;
  let n = 0;
  for (let t = de.getTime() + DIA_MS; t < ate.getTime() + DIA_MS; t += DIA_MS) {
    const dia = new Date(t - BAHIA_MS).getUTCDay();
    if (dia !== 0 && dia !== 6) n++;
  }
  return n;
}

/** O melhor encaixe entre os CNAEs que a IA apontou. */
export function melhorEncaixe(cnaes: { codigo: string; encaixe: string }[]) {
  return cnaes.reduce<{ codigo: string; encaixe: string } | null>(
    (m, c) => ((NOTA_ENCAIXE[c.encaixe] ?? 0) > (NOTA_ENCAIXE[m?.encaixe ?? ""] ?? -1) ? c : m),
    null,
  );
}

export function criterioEncaixe(cnaes: { codigo: string; encaixe: string }[]): Criterio {
  const m = melhorEncaixe(cnaes);
  if (!m) return { nota: 0, motivo: "nenhum CNAE da empresa combina com o objeto" };
  return { nota: NOTA_ENCAIXE[m.encaixe] ?? 0, motivo: `encaixe ${m.encaixe} no CNAE ${m.codigo}` };
}

export function criterioMeEpp(
  porte: string,
  itens: { beneficioMeEpp: string | null }[],
  valor: string | null,
  tetoMeEpp: string | null,
): Criterio {
  if (porte !== "ME" && porte !== "EPP") return { nota: 0, motivo: "a empresa não é ME nem EPP" };
  const bs = itens.map((i) => i.beneficioMeEpp);
  if (bs.includes("exclusiva")) return { nota: 1, motivo: "participação exclusiva para ME/EPP" };
  if (bs.includes("cota_reservada")) return { nota: 0.5, motivo: "cota reservada para ME/EPP" };
  if (bs.some((b) => b !== null)) return { nota: 0, motivo: "sem benefício de participação para ME/EPP" };
  // O edital não informa: vale o teto da configuração (a lei põe exclusiva até R$ 80 mil por item).
  if (tetoMeEpp !== null && valor !== null && Number(valor) <= Number(tetoMeEpp)) {
    return { nota: 1, motivo: `edital sem benefício informado; valor até o teto ME/EPP de ${reais(Number(tetoMeEpp))}, exclusiva presumida` };
  }
  return { nota: 0, motivo: "edital sem benefício informado para ME/EPP" };
}

export function criterioDistancia(
  tipoCnae: string | undefined,
  edital: { municipio: Coordenada | null },
  empresa: { base: Coordenada; raioKm: number; atendeFora: boolean },
  faixasFrete: FaixaFrete[],
): Criterio {
  if (tipoCnae === "servico_remoto") return { nota: 1, motivo: "serviço remoto: a distância não conta", ignorado: true };
  if (tipoCnae === "servico_presencial" && empresa.atendeFora) {
    return { nota: 1, motivo: "serviço presencial, e a empresa atende fora do raio", ignorado: true };
  }
  const { municipio: m } = edital;
  const { base } = empresa;
  if (m?.latitude == null || m.longitude == null || base.latitude == null || base.longitude == null) {
    return { nota: 0.5, motivo: "distância desconhecida (falta coordenada do município ou da cidade base)" };
  }
  const d = distanciaKm({ latitude: base.latitude, longitude: base.longitude }, { latitude: m.latitude, longitude: m.longitude });
  const km = Math.round(d);
  if (tipoCnae === "equipamento") {
    const faixa = faixasFrete.find((f) => d <= f.ateKm);
    return { nota: faixa?.nota ?? 0, motivo: `equipamento a ${km} km: ${faixa ? "frete estimado na faixa até " + faixa.ateKm + " km" : "frete acima da maior faixa"}` };
  }
  return { nota: limitar(1 - d / empresa.raioKm), motivo: `serviço presencial a ${km} km, raio de ${empresa.raioKm} km` };
}

export function criterioValor(valor: string | null, sigiloso: boolean, min: string | null, max: string | null): Criterio {
  if (sigiloso) return { nota: 0.5, motivo: "valor sigiloso" };
  if (valor === null) return { nota: 0.5, motivo: "valor não informado" };
  const v = Number(valor);
  // ponytail: razão simples; troque por curva se a faixa for muito larga.
  if (max !== null && v > Number(max)) return { nota: limitar(Number(max) / v), motivo: `${reais(v)} acima da faixa (máximo ${reais(Number(max))})` };
  if (min !== null && v < Number(min)) return { nota: limitar(v / Number(min)), motivo: `${reais(v)} abaixo da faixa (mínimo ${reais(Number(min))})` };
  return { nota: 1, motivo: `${reais(v)} dentro da faixa da empresa` };
}

export function criterioPrazo(modalidade: number | null, prazo: Date | null, agora: Date): Criterio {
  if (!prazo) return { nota: 0.5, motivo: "edital sem data de encerramento" };
  const du = diasUteisAte(agora, prazo);
  const cheio = modalidade === DISPENSA ? DIAS_UTEIS_CHEIO_DISPENSA : DIAS_UTEIS_CHEIO;
  const alerta = du < DIAS_UTEIS_ALERTA;
  return {
    nota: limitar(du / cheio),
    motivo: `${du} dia(s) útil(eis) até o encerramento${modalidade === DISPENSA ? " (dispensa)" : ""}${alerta ? ": prazo curto, atenção" : ""}`,
    ...(alerta && { alerta }),
  };
}

export function criterioDocumentos(): Criterio {
  return { nota: 0.5, motivo: "pasta de documentos chega na fase 2" };
}
