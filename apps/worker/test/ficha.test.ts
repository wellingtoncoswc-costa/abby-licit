import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { classificacao, criarArmazemIa, ficha, editalArquivo, semearExemplo, semearMunicipios, upsertEdital } from "@abby-licit/db";
import { criarBaseDeTeste } from "@abby-licit/db/teste";
import { contratacaoParaEdital, type Contratacao, type SdkIa } from "@abby-licit/core";
import { gerarFicha, type DepsFicha } from "../src/jobs/ficha.js";

const PDF = Buffer.from(
  `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 60>>stream
BT /F1 12 Tf 10 50 Td (Visita tecnica obrigatoria no predio da prefeitura) Tj ET
endstream
endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R/Size 6>>
%%EOF`,
);

const contratacao = (n: number): Contratacao => ({
  numeroControlePNCP: `33333333000191-1-${String(n).padStart(6, "0")}/2026`,
  orgaoEntidade: { cnpj: "33333333000191", razaoSocial: "MUNICIPIO FICTICIO", esferaId: "M" },
  unidadeOrgao: { ufSigla: "BA", municipioNome: "Itabela", codigoIbge: "2914653" },
  modalidadeId: 6,
  objetoCompra: "Manutenção de computadores",
  valorTotalEstimado: 45000,
  anoCompra: 2026,
  sequencialCompra: n,
});

const FICHA = {
  objeto: { valor: "Manutenção de computadores", arquivo: 1, pagina: 1 },
  itens_interesse: [],
  datas: { abertura: null, encerramento: null, sessao: null, impugnacao: null, esclarecimentos: null },
  portal: null,
  criterio_julgamento: null,
  regime: null,
  exigencias: { atestados: [], visita_tecnica: { valor: "Visita obrigatória", obrigatoria: true, arquivo: 1, pagina: 1 }, amostra: null },
  riscos: [],
};

describe.skipIf(!process.env.DATABASE_URL_TESTE)("job de ficha", () => {
  let base: Awaited<ReturnType<typeof criarBaseDeTeste>>;
  let empresaId: number;
  let enviados: Record<string, unknown>[];
  let guardados: Map<string, Uint8Array>;
  let ranking: { editalId: number; empresaId: number }[];
  let conteudo: Buffer;
  let deps: DepsFicha;

  beforeAll(async () => {
    base = await criarBaseDeTeste();
    await semearMunicipios(base.db);
    empresaId = await semearExemplo(base.db);
  });
  afterAll(async () => base?.apagar());

  beforeEach(async () => {
    await base.db.delete(ficha);
    await base.db.delete(editalArquivo);
    await base.db.delete(classificacao);
    enviados = [];
    ranking = [];
    guardados = new Map();
    conteudo = PDF;
    const sdk: SdkIa = {
      messages: {
        create: async (p) => {
          enviados.push(p);
          return { content: [{ type: "text", text: JSON.stringify(FICHA) }], stop_reason: "end_turn", usage: { input_tokens: 2000, output_tokens: 300 } };
        },
        batches: {} as SdkIa["messages"]["batches"],
      },
    };
    deps = {
      db: base.db,
      ia: { sdk, armazem: criarArmazemIa(base.db) },
      modelo: "claude-haiku-5-5",
      armazenamento: { put: async (k, c) => void guardados.set(k, c), get: async (k) => guardados.get(k)! },
      cliente: {
        listarArquivos: async () => ({
          arquivos: [
            { sequencialDocumento: 2, titulo: "Planilha", tipoDocumentoNome: "Anexo", url: "https://pncp.gov.br/x/2" },
            { sequencialDocumento: 1, titulo: "Edital", tipoDocumentoNome: "Edital", url: "https://pncp.gov.br/x/1" },
          ],
          invalidos: [],
        }),
        baixarArquivo: async () => ({ corpo: new Response(new Uint8Array(conteudo)).body!, tipo: "application/pdf", tamanho: conteudo.length }),
      },
      enfileirarRanking: async (i) => void ranking.push(...i),
    };
  });

  const gravar = async (n: number) => {
    const { edital, orgao } = contratacaoParaEdital(contratacao(n));
    return (await upsertEdital(base.db, edital, { ...orgao, tipo: "prefeitura", municipioIbge: edital.municipioIbge, uf: edital.uf })).id;
  };

  it("baixa, guarda, extrai, chama a IA com marcador de página e grava a ficha", async () => {
    const editalId = await gravar(1);
    expect(await gerarFicha(deps, { editalId, empresaId })).toBe("gerada");
    expect(enviados).toHaveLength(1);
    expect(JSON.stringify(enviados[0])).toContain("[página 1]");
    expect([...guardados.keys()].sort()).toEqual([`editais/${editalId}/1.pdf`, `editais/${editalId}/2.pdf`]);
    const [f] = await base.db.select().from(ficha);
    expect(f).toMatchObject({ editalId, nivel: "resumida", modelo: "claude-haiku-5-5" });
    expect((f!.dados as { objeto: { pagina: number }; leitura_parcial: boolean }).objeto.pagina).toBe(1);
    expect((f!.dados as { leitura_parcial: boolean }).leitura_parcial).toBe(false);
    expect(await base.db.select().from(editalArquivo)).toHaveLength(2);
  });

  it("visita técnica obrigatória pede novo cálculo do ranking", async () => {
    const editalId = await gravar(2);
    await gerarFicha(deps, { editalId, empresaId });
    expect(ranking).toEqual([{ editalId, empresaId }]);
  });

  it("ficha já existente não chama a IA de novo", async () => {
    const editalId = await gravar(3);
    await gerarFicha(deps, { editalId, empresaId });
    expect(await gerarFicha(deps, { editalId, empresaId })).toBe("existente");
    expect(enviados).toHaveLength(1);
  });

  it("arquivo que não é PDF não vira ficha", async () => {
    conteudo = Buffer.from("<html>não sou pdf</html>");
    const editalId = await gravar(4);
    expect(await gerarFicha(deps, { editalId, empresaId })).toBe("sem-arquivos");
    expect(enviados).toHaveLength(0);
  });
});
