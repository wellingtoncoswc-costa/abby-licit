import { normalizar } from "../texto/normalizar.js";

export interface EntradaSugestao {
  /** Objetos dos editais que o usuário marcou "não serve" para este CNAE. */
  naoServe: string[];
  /** Objetos marcados "serve" para este CNAE. */
  serve: string[];
  /** Dos "serve", os que os termos do CNAE não acharam: só a IA os ligou ao CNAE. */
  servePelaIa: string[];
  /** Termos que já existem (do CNAE, aceitos ou recusados), já normalizados. */
  existentes: string[];
  /** Quantos editais diferentes precisam ter o termo. */
  minimo?: number;
  /** Quantas sugestões devolver de cada tipo. */
  limite?: number;
}

export interface Sugestao {
  termo: string;
  evidencias: number;
}

const MINIMO = 3;
const LIMITE = 10;
const MIN_LETRAS = 4;
const VAZIAS = new Set([
  "para", "com", "sem", "uma", "dos", "das", "pelo", "pela", "pelos", "pelas", "nos", "nas", "por", "sobre", "entre", "ate", "aos", "como",
  "contratacao", "empresa", "especializada", "aquisicao", "fornecimento", "prestacao", "servicos", "servico", "registro", "precos", "futura", "eventual",
  "atender", "necessidades", "secretaria", "municipal", "municipio", "prefeitura", "diversas", "diversos", "demais", "destinados", "destinado", "objeto",
]);

/** Palavras do objeto, sem acento, sem ligação e sem números. */
function palavras(objeto: string) {
  return normalizar(objeto)
    .split(" ")
    .filter((p) => p.length >= MIN_LETRAS && !/\d/.test(p) && !VAZIAS.has(p));
}

/** Palavras e pares de palavras seguidas, uma vez por edital (conta em quantos editais aparece). */
function termosDe(objeto: string) {
  const p = palavras(objeto);
  const t = new Set(p);
  for (let i = 0; i + 1 < p.length; i++) t.add(`${p[i]} ${p[i + 1]}`);
  return t;
}

function frequencia(objetos: string[]) {
  const f = new Map<string, number>();
  for (const o of objetos) for (const t of termosDe(o)) f.set(t, (f.get(t) ?? 0) + 1);
  return f;
}

/**
 * Se as duas palavras só aparecem juntas ("help desk"), fica o par; senão ficam as palavras, que são mais gerais,
 * e o par que contém uma delas sai. Também tira o que já existe como termo.
 */
function enxugar(candidatos: Sugestao[], existentes: string[]) {
  const evidencias = new Map(candidatos.map((c) => [c.termo, c.evidencias]));
  const soNoPar = new Set<string>();
  for (const c of candidatos) {
    const [a, b] = c.termo.split(" ");
    if (b !== undefined && evidencias.get(a!) === c.evidencias && evidencias.get(b) === c.evidencias) soNoPar.add(a!).add(b);
  }
  const palavrasSozinhas = new Set(candidatos.filter((c) => !c.termo.includes(" ") && !soNoPar.has(c.termo)).map((c) => c.termo));
  return candidatos
    .filter((c) => (c.termo.includes(" ") ? !c.termo.split(" ").some((p) => palavrasSozinhas.has(p)) : !soNoPar.has(c.termo)))
    .filter((c) => !existentes.some((e) => e.includes(c.termo) || c.termo.includes(e)))
    .sort((a, b) => b.evidencias - a.evidencias || a.termo.localeCompare(b.termo));
}

/**
 * Termos de excluir: aparecem em pelo menos `minimo` "não serve" e em nenhum "serve".
 * Termos de incluir: aparecem em pelo menos `minimo` "serve" que só a IA ligou ao CNAE e em nenhum "não serve".
 */
export function sugerirTermos(e: EntradaSugestao): { excluir: Sugestao[]; incluir: Sugestao[] } {
  const minimo = e.minimo ?? MINIMO;
  const limite = e.limite ?? LIMITE;
  const existentes = e.existentes.map((x) => normalizar(x)).filter(Boolean);
  const nao = frequencia(e.naoServe);
  const sim = frequencia(e.serve);
  const ia = frequencia(e.servePelaIa);
  const excluir = [...nao].filter(([t, n]) => n >= minimo && !sim.has(t)).map(([termo, evidencias]) => ({ termo, evidencias }));
  const incluir = [...ia].filter(([t, n]) => n >= minimo && !nao.has(t)).map(([termo, evidencias]) => ({ termo, evidencias }));
  return { excluir: enxugar(excluir, existentes).slice(0, limite), incluir: enxugar(incluir, existentes).slice(0, limite) };
}
