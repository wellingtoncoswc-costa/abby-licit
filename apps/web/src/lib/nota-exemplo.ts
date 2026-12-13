export const CRITERIOS = [
  { chave: "encaixe", nome: "Encaixe nos CNAEs" },
  { chave: "me_epp", nome: "Benefício ME/EPP" },
  { chave: "distancia", nome: "Distância" },
  { chave: "valor", nome: "Valor" },
  { chave: "prazo", nome: "Prazo para preparar" },
  { chave: "documentos", nome: "Documentos" },
] as const;

/** Edital fictício (manutenção de computadores em Eunápolis) com a nota 0 a 1 de cada critério. */
export const EDITAL_EXEMPLO = {
  objeto: "Manutenção preventiva e corretiva de computadores",
  local: "Eunápolis/BA, 30 km",
  notas: { encaixe: 1, me_epp: 1, distancia: 0.85, valor: 1, prazo: 0.8, documentos: 0.5 } as Record<string, number>,
};

/** Soma ponderada normalizada para 0 a 100. A conta de verdade fica na T12; esta só dá a prévia da tela. */
export function notaExemplo(pesos: Record<string, number>) {
  const soma = Object.values(pesos).reduce((a, b) => a + b, 0);
  if (soma === 0) return 0;
  const bruta = CRITERIOS.reduce((a, c) => a + (pesos[c.chave] ?? 0) * (EDITAL_EXEMPLO.notas[c.chave] ?? 0), 0);
  return Math.round((bruta / soma) * 100);
}
