import { describe, expect, it } from "vitest";
import { esquemaFicha, montarEntradaFicha, selecionarPaginas } from "../src/ia/prompts/ficha-resumida.js";

const pag = (numero: number, texto: string) => ({ numero, texto, ocr: false });
const VAZIA = {
  objeto: null,
  itens_interesse: [],
  datas: { abertura: null, encerramento: null, sessao: null, impugnacao: null, esclarecimentos: null },
  portal: null,
  criterio_julgamento: null,
  regime: null,
  exigencias: { atestados: [], visita_tecnica: null, amostra: null },
  riscos: [],
};

describe("ficha resumida", () => {
  it("a entrada marca arquivo e página", () => {
    const e = montarEntradaFicha({ orgao: "Prefeitura X", objeto: "Notebooks" }, [{ titulo: "Edital", paginas: [pag(1, "aaa"), pag(2, "bbb")] }]);
    expect(e).toContain("=== ARQUIVO 1: Edital ===");
    expect(e).toContain("[página 2]\nbbb");
  });

  it("o schema aceita campo nulo e rejeita valor sem página", () => {
    expect(esquemaFicha.safeParse(VAZIA).success).toBe(true);
    expect(esquemaFicha.safeParse({ ...VAZIA, objeto: { valor: "Notebooks", arquivo: 1 } }).success).toBe(false);
    expect(esquemaFicha.safeParse({ ...VAZIA, objeto: { valor: "Notebooks", arquivo: 1, pagina: 0 } }).success).toBe(false);
    expect(esquemaFicha.safeParse({ ...VAZIA, objeto: { valor: "Notebooks", arquivo: 1, pagina: 4 } }).success).toBe(true);
  });

  it("sem estourar o limite, não corta nada", () => {
    const r = selecionarPaginas([{ titulo: "E", paginas: [pag(1, "abc")] }], 100);
    expect(r.parcial).toBe(false);
  });

  it("acima do limite, fica com o preâmbulo e as páginas de habilitação e prazo, e marca parcial", () => {
    const paginas = Array.from({ length: 10 }, (_, i) => pag(i + 1, i === 7 ? "Da habilitação: atestado. Prazo de entrega." : "x".repeat(40)));
    const r = selecionarPaginas([{ titulo: "E", paginas }], 40 * 3 + 45);
    expect(r.parcial).toBe(true);
    expect(r.arquivos[0]!.paginas.map((p) => p.numero)).toEqual([1, 2, 3, 8]);
  });
});
