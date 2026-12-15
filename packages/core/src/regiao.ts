export interface Coordenada {
  latitude: number | null;
  longitude: number | null;
}

const RAIO_TERRA_KM = 6371;
const rad = (g: number) => (g * Math.PI) / 180;

/** Distância em km pela fórmula de Haversine. */
export function distanciaKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAIO_TERRA_KM * Math.asin(Math.sqrt(h));
}

/** Municípios (com coordenada) a até `raioKm` da base, do mais perto ao mais longe; a própria base entra com 0 km. */
export function municipiosNoRaio<M extends Coordenada>(base: Coordenada, raioKm: number, municipios: M[]) {
  if (base.latitude == null || base.longitude == null) return [];
  const b = { latitude: base.latitude, longitude: base.longitude };
  const dentro: { municipio: M; distanciaKm: number }[] = [];
  for (const m of municipios) {
    if (m.latitude == null || m.longitude == null) continue;
    const d = distanciaKm(b, { latitude: m.latitude, longitude: m.longitude });
    if (d <= raioKm) dentro.push({ municipio: m, distanciaKm: d });
  }
  return dentro.sort((x, y) => x.distanciaKm - y.distanciaKm);
}

export interface ResultadoRegiao {
  naRegiao: boolean;
  /** Nulo quando não dá para calcular. */
  distanciaKm: number | null;
  motivo: string;
}

/** O edital está no raio da empresa? Sem município (ou sem coordenada) conta como fora, com o motivo. */
export function editalNaRegiao(
  edital: { municipio: Coordenada | null },
  empresa: { base: Coordenada; raioKm: number },
): ResultadoRegiao {
  const { municipio: m } = edital;
  const { base } = empresa;
  if (m?.latitude == null || m.longitude == null) {
    return { naRegiao: false, distanciaKm: null, motivo: "edital sem município com coordenada" };
  }
  if (base.latitude == null || base.longitude == null) {
    return { naRegiao: false, distanciaKm: null, motivo: "empresa sem cidade base com coordenada" };
  }
  const d = distanciaKm({ latitude: base.latitude, longitude: base.longitude }, { latitude: m.latitude, longitude: m.longitude });
  const naRegiao = d <= empresa.raioKm;
  return {
    naRegiao,
    distanciaKm: d,
    motivo: `a ${Math.round(d)} km da cidade base, ${naRegiao ? "dentro" : "fora"} do raio de ${empresa.raioKm} km`,
  };
}

/** Macrorregiões do IBGE e as UFs de cada uma. */
export const REGIOES_UF = {
  N: ["AC", "AM", "AP", "PA", "RO", "RR", "TO"],
  NE: ["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"],
  CO: ["DF", "GO", "MS", "MT"],
  SE: ["ES", "MG", "RJ", "SP"],
  S: ["PR", "RS", "SC"],
} as const;
export type RegiaoBrasil = keyof typeof REGIOES_UF;
