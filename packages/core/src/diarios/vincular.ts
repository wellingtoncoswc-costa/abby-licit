import { normalizar } from "../texto/normalizar.js";

export interface AvisoParaVinculo {
  orgao: string | null;
  numeroProcesso: string | null;
  objeto: string;
  dataAbertura: Date | null;
}

export interface CandidatoPncp {
  id: number;
  orgao: string | null;
  numeroProcesso: string | null;
  objeto: string;
  dataAbertura: Date | null;
}

const VAZIAS = new Set(["de", "da", "do", "das", "dos", "e", "municipio", "municipal", "prefeitura", "camara", "para", "a", "o", "em"]);
const DIA_MS = 86_400_000;

const palavras = (s: string) => new Set(normalizar(s).split(" ").filter((w) => w.length > 2 && !VAZIAS.has(w)));

function parecidos(a: string, b: string, minimo: number) {
  const x = palavras(a);
  const y = palavras(b);
  if (x.size === 0 || y.size === 0) return false;
  let comuns = 0;
  for (const w of x) if (y.has(w)) comuns++;
  return comuns / Math.min(x.size, y.size) >= minimo;
}

/** "Processo nº 0123/2026" e "123/26" viram o número "123/26"; "DISP017/2026" também traz o prefixo "DISP". */
export function chaveProcesso(s: string | null): { numero: string; prefixo: string } | null {
  const m = s?.match(/([A-Za-z]*)\s*(\d+)\s*\/\s*(\d{2,4})/);
  return m ? { numero: `${Number(m[2])}/${m[3]!.slice(-2)}`, prefixo: m[1]!.toUpperCase() } : null;
}

/**
 * O edital do PNCP que é o mesmo do aviso do diário, ou nulo. Vale o mesmo número de processo (e o mesmo prefixo, ou objeto parecido) com órgão parecido,
 * ou (sem número) órgão parecido, abertura no mesmo dia (±1) e objeto parecido.
 */
export function acharPar(a: AvisoParaVinculo, candidatos: CandidatoPncp[]): number | null {
  const proc = chaveProcesso(a.numeroProcesso);
  for (const c of candidatos) {
    const mesmoOrgao = a.orgao === null || c.orgao === null || parecidos(a.orgao, c.orgao, 0.6);
    if (!mesmoOrgao) continue;
    const outro = chaveProcesso(c.numeroProcesso);
    // O mesmo número de processo existe em modalidades diferentes (DISP017/2026 e PP017/2026): com prefixos diferentes, só vale se o objeto também combina.
    if (proc && outro && proc.numero === outro.numero && (proc.prefixo === outro.prefixo || ((!proc.prefixo || !outro.prefixo) && parecidos(a.objeto, c.objeto, 0.4)))) return c.id;
    const mesmoDia = a.dataAbertura && c.dataAbertura && Math.abs(a.dataAbertura.getTime() - c.dataAbertura.getTime()) <= DIA_MS;
    if (!proc && a.orgao !== null && mesmoDia && parecidos(a.objeto, c.objeto, 0.5)) return c.id;
  }
  return null;
}
