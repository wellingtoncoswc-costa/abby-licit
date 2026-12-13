/** Data civil de `agora` no fuso dado, como meia-noite UTC (é assim que `dataPncp` formata). */
export function dataLocal(agora: Date, fuso: string): Date {
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
  return new Date(`${iso}T00:00:00Z`);
}

const UM_DIA = 86_400_000;

/** Janela da coleta de publicadas: ontem e hoje no fuso da empresa, para pegar o que foi publicado perto da virada. */
export function janelaPadrao(agora: Date, fuso: string) {
  const hoje = dataLocal(agora, fuso);
  return { de: new Date(hoje.getTime() - UM_DIA), ate: hoje };
}
