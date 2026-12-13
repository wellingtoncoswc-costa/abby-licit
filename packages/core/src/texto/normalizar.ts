/** Minúsculas, sem acento, só letras, números, hífen e barra, espaços únicos. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\-/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
