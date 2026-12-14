import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

export interface PaginaPdf {
  numero: number;
  texto: string;
  ocr: boolean;
}

export interface OpcoesExtracao {
  maxBytes: number;
  maxPaginas: number;
  /** Página com menos caracteres que isto passa pelo OCR. */
  minCaracteres: number;
  /** Resolução do `pdftoppm` antes do OCR. */
  dpi: number;
}

export const OPCOES_EXTRACAO: OpcoesExtracao = { maxBytes: 50 * 1024 * 1024, maxPaginas: 300, minCaracteres: 40, dpi: 200 };

/** Roda um programa e devolve o que ele escreveu na saída padrão. */
export type Executor = (comando: string, args: string[]) => Promise<Buffer>;

const execArquivo = promisify(execFile);
const executarProcesso: Executor = async (comando, args) =>
  (await execArquivo(comando, args, { encoding: "buffer", maxBuffer: 256 * 1024 * 1024, timeout: 180_000 })).stdout;

export interface ExtracaoPdf {
  paginas: PaginaPdf[];
  /** O PDF tem mais páginas que o limite; as sobras foram descartadas. */
  truncado: boolean;
  usouOcr: boolean;
}

/** Texto de cada página com `pdftotext -layout`; página quase vazia (escaneada) passa por `pdftoppm` + `tesseract -l por`. */
export async function extrairPdf(bytes: Uint8Array, opcoes: Partial<OpcoesExtracao> = {}, executar: Executor = executarProcesso): Promise<ExtracaoPdf> {
  const o = { ...OPCOES_EXTRACAO, ...opcoes };
  if (bytes.length > o.maxBytes) throw new Error(`PDF de ${bytes.length} bytes passa do limite de ${o.maxBytes}.`);
  const dir = await mkdtemp(join(tmpdir(), "abby-pdf-"));
  try {
    const pdf = join(dir, "arquivo.pdf");
    await writeFile(pdf, bytes);
    // Pede uma página a mais só para saber se passou do limite.
    const texto = (await executar("pdftotext", ["-layout", "-l", String(o.maxPaginas + 1), pdf, "-"])).toString("utf8");
    const brutas = texto.split("\f");
    if (brutas.at(-1)?.trim() === "") brutas.pop(); // o texto termina em \f
    const truncado = brutas.length > o.maxPaginas;
    const paginas: PaginaPdf[] = [];
    for (const [i, bruto] of brutas.slice(0, o.maxPaginas).entries()) {
      const numero = i + 1;
      let pagina: PaginaPdf = { numero, texto: bruto.trim(), ocr: false };
      if (pagina.texto.length < o.minCaracteres) {
        const base = join(dir, `p${numero}`);
        await executar("pdftoppm", ["-r", String(o.dpi), "-f", String(numero), "-l", String(numero), "-png", "-singlefile", pdf, base]);
        const lido = (await executar("tesseract", [`${base}.png`, "stdout", "-l", "por"])).toString("utf8").trim();
        if (lido.length > pagina.texto.length) pagina = { numero, texto: lido, ocr: true };
      }
      paginas.push(pagina);
    }
    return { paginas, truncado, usouOcr: paginas.some((p) => p.ocr) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
