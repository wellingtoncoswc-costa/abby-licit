import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { extrairPdf, type Executor } from "../src/pdf/extrair.js";

const temPoppler = (() => {
  try {
    execFileSync("pdftotext", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

/** PDF de uma página com texto, escrito à mão (o pdftotext refaz a tabela de referências). */
const PDF_TEXTO = Buffer.from(
  `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 60>>stream
BT /F1 12 Tf 10 50 Td (Objeto: manutencao de computadores) Tj ET
endstream
endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R/Size 6>>
%%EOF`,
);

describe("extração de PDF", () => {
  it.skipIf(!temPoppler)("lê o texto de um PDF real, sem OCR", async () => {
    const r = await extrairPdf(PDF_TEXTO, { minCaracteres: 10 }); // sem OCR, que o CI não tem
    expect(r.usouOcr).toBe(false);
    expect(r.paginas).toHaveLength(1);
    expect(r.paginas[0]?.texto).toContain("manutencao de computadores");
  });

  it("página escaneada (quase sem texto) passa pelo OCR; a de texto não", async () => {
    const chamadas: string[] = [];
    const executar: Executor = async (cmd) => {
      chamadas.push(cmd);
      if (cmd === "pdftotext") return Buffer.from("Página um com texto suficiente para não precisar de OCR nenhum.\f \f");
      if (cmd === "tesseract") return Buffer.from("Texto lido pelo OCR da página escaneada, com várias palavras.\n");
      return Buffer.alloc(0);
    };
    const r = await extrairPdf(Buffer.from("%PDF"), {}, executar);
    expect(r.paginas.map((p) => p.ocr)).toEqual([false, true]);
    expect(r.paginas[1]?.texto).toMatch(/OCR/);
    expect(r.usouOcr).toBe(true);
    expect(chamadas.filter((c) => c === "tesseract")).toHaveLength(1);
  });

  it("corta no limite de páginas e avisa", async () => {
    const executar: Executor = async () => Buffer.from(Array.from({ length: 4 }, (_, i) => `página ${i + 1} ${"x".repeat(50)}`).join("\f") + "\f");
    const r = await extrairPdf(Buffer.from("%PDF"), { maxPaginas: 3 }, executar);
    expect(r.paginas).toHaveLength(3);
    expect(r.truncado).toBe(true);
  });

  it("recusa arquivo maior que o limite", async () => {
    await expect(extrairPdf(Buffer.alloc(11), { maxBytes: 10 })).rejects.toThrow(/limite/);
  });
});
