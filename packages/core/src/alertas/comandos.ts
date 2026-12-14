export type Comando = "detalhes" | "serve" | "descartar" | "ajuda" | "start";

const FORMA = /^\/?(detalhes|serve|descartar|ajuda|start)(?:@\w+)?(?:\s+(\d{1,3}))?\s*$/i;

/** "descartar 2", "/descartar 2" e "/descartar@meu_bot 2" viram um comando; conversa solta vira nulo. */
export function interpretarComando(texto: string | undefined): { comando: Comando; n: number | null } | null {
  const m = texto?.trim().match(FORMA);
  return m ? { comando: m[1]!.toLowerCase() as Comando, n: m[2] ? Number(m[2]) : null } : null;
}
