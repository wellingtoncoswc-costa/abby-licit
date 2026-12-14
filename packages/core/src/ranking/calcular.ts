import { editalNaRegiao, type Coordenada } from "../regiao.js";
import {
  criterioDistancia,
  criterioDocumentos,
  criterioEncaixe,
  criterioMeEpp,
  criterioPrazo,
  criterioValor,
  melhorEncaixe,
  type Criterio,
  type FaixaFrete,
} from "./criterios.js";

export interface EntradaRanking {
  edital: {
    modalidade: number | null;
    valorEstimado: string | null;
    sigiloso: boolean;
    dataEncerramento: Date | null;
    municipio: Coordenada | null;
    itens: { beneficioMeEpp: string | null }[];
  };
  cnaes: { codigo: string; encaixe: string }[];
  empresa: {
    porte: string;
    valorMin: string | null;
    valorMax: string | null;
    base: Coordenada;
    raioKm: number;
    atendeFora: boolean;
    /** Tipo de cada CNAE da empresa, por código. */
    tipoCnae: Record<string, string>;
  };
  config: { pesos: Record<string, number>; tetoMeEpp: string | null; faixasFrete: FaixaFrete[] };
  /** Da ficha (T13), quando já existe. */
  visitaTecnicaObrigatoria?: boolean;
}

export interface ResultadoRanking {
  /** 0 a 100; zero quando eliminado. */
  nota: number;
  criterios: Record<string, Criterio>;
  eliminado: boolean;
  motivoEliminacao: string | null;
}

/** Motivo para tirar o edital do ranking, ou nulo. O atestado que a empresa não tem espera a fase 2 (pasta de documentos). */
export function eliminar(e: Pick<EntradaRanking, "edital" | "cnaes" | "empresa" | "visitaTecnicaObrigatoria">, agora: Date): string | null {
  const { dataEncerramento } = e.edital;
  if (dataEncerramento && dataEncerramento <= agora) return "prazo encerrado";
  if (e.cnaes.length === 0) return "nenhum CNAE da empresa combina com o objeto";
  if (e.visitaTecnicaObrigatoria && !e.empresa.atendeFora) {
    const r = editalNaRegiao(e.edital, { base: e.empresa.base, raioKm: e.empresa.raioKm });
    if (!r.naRegiao) return `visita técnica obrigatória, ${r.motivo}`;
  }
  return null;
}

/** Soma ponderada pelos pesos da configuração, normalizada para 0 a 100. */
export function calcularRanking(e: EntradaRanking, agora: Date): ResultadoRanking {
  const { edital, empresa, config } = e;
  const tipo = empresa.tipoCnae[melhorEncaixe(e.cnaes)?.codigo ?? ""];
  const criterios: Record<string, Criterio> = {
    encaixe: criterioEncaixe(e.cnaes),
    me_epp: criterioMeEpp(empresa.porte, edital.itens, edital.valorEstimado, config.tetoMeEpp),
    distancia: criterioDistancia(tipo, edital, empresa, config.faixasFrete),
    valor: criterioValor(edital.valorEstimado, edital.sigiloso, empresa.valorMin, empresa.valorMax),
    prazo: criterioPrazo(edital.modalidade, edital.dataEncerramento, agora),
    documentos: criterioDocumentos(),
  };
  let soma = 0;
  let pesos = 0;
  for (const [nome, c] of Object.entries(criterios)) {
    if (c.ignorado) continue;
    const p = config.pesos[nome] ?? 0;
    soma += p * c.nota;
    pesos += p;
  }
  const motivoEliminacao = eliminar(e, agora);
  const nota = motivoEliminacao || pesos === 0 ? 0 : Math.round((soma / pesos) * 10_000) / 100;
  return { nota, criterios, eliminado: motivoEliminacao !== null, motivoEliminacao };
}
