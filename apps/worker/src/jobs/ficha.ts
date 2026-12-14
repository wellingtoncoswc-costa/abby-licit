import {
  chamar,
  esquemaFicha,
  extrairPdf,
  montarEntradaFicha,
  montarSistemaFicha,
  selecionarPaginas,
  type Armazenamento,
  type ArquivoParaFicha,
  type ClientePncp,
  type Contratacao,
  type DepsIa,
  type OpcoesExtracao,
} from "@abby-licit/core";
import { arquivosDoEdital, editalParaFicha, fichaExiste, perfilClassificacao, salvarArquivo, salvarFicha, type Db } from "@abby-licit/db";
import type { JobEdital } from "./ranking.js";

const MAX_ARQUIVOS = 3;
/** ~100 mil tokens de português; acima disso a ficha lê só as páginas mais úteis. */
const MAX_CHARS_ENTRADA = 400_000;
const ARQUIVO_PREFERIDO = [/edital/i, /termo de refer/i];

export interface DepsFicha {
  db: Db;
  ia: DepsIa;
  /** `IA_MODELO_LEITURA`. */
  modelo: string;
  armazenamento: Armazenamento;
  cliente: Pick<ClientePncp, "listarArquivos" | "baixarArquivo">;
  /** Recalcular o ranking quando a ficha traz motivo de eliminação. */
  enfileirarRanking: (itens: JobEdital[]) => Promise<void>;
  opcoesPdf?: Partial<OpcoesExtracao>;
  maxCharsEntrada?: number;
  log?: (msg: string) => void;
}

export type EstadoFicha = "ignorado" | "existente" | "sem-arquivos" | "gerada";

const prioridade = (a: { titulo?: string | null; tipoDocumentoNome?: string | null }) => {
  const i = ARQUIVO_PREFERIDO.findIndex((r) => r.test(`${a.tipoDocumentoNome ?? ""} ${a.titulo ?? ""}`));
  return i === -1 ? ARQUIVO_PREFERIDO.length : i;
};

/** Texto por página dos arquivos do edital: reaproveita o que já foi baixado, senão baixa do PNCP, guarda e extrai. */
async function lerArquivos(deps: DepsFicha, e: NonNullable<Awaited<ReturnType<typeof editalParaFicha>>>) {
  const { db, log = () => {} } = deps;
  const prontos = await arquivosDoEdital(db, e.id);
  const lidos: (ArquivoParaFicha & { ocr: boolean; truncado: boolean })[] = prontos
    .filter((a) => a.textoExtraido)
    .map((a) => ({
      titulo: a.titulo ?? "arquivo",
      paginas: a.textoExtraido!.split("\f").map((texto, i) => ({ numero: i + 1, texto, ocr: a.usouOcr })),
      ocr: a.usouOcr,
      truncado: false,
    }));
  if (lidos.length > 0) return lidos;

  const b = e.bruto as Contratacao | null;
  if (!b?.orgaoEntidade?.cnpj || !b.anoCompra || !b.sequencialCompra) return lidos;
  const { arquivos } = await deps.cliente.listarArquivos(b.orgaoEntidade.cnpj, b.anoCompra, b.sequencialCompra);
  for (const a of [...arquivos].sort((x, y) => prioridade(x) - prioridade(y)).slice(0, MAX_ARQUIVOS)) {
    try {
      const { corpo } = await deps.cliente.baixarArquivo(a.url);
      const bytes = new Uint8Array(await new Response(corpo).arrayBuffer());
      if (Buffer.from(bytes.subarray(0, 5)).toString("latin1") !== "%PDF-") {
        log(`edital ${e.id}: "${a.titulo}" não é PDF, ignorado`);
        continue;
      }
      const chave = `editais/${e.id}/${a.sequencialDocumento}.pdf`;
      await deps.armazenamento.put(chave, bytes, "application/pdf");
      const x = await extrairPdf(bytes, deps.opcoesPdf);
      await salvarArquivo(db, {
        editalId: e.id,
        tipo: a.tipoDocumentoNome ?? null,
        titulo: a.titulo ?? null,
        urlOrigem: a.url,
        chaveArmazenamento: chave,
        tamanho: bytes.length,
        paginas: x.paginas.length,
        textoExtraido: x.paginas.map((p) => p.texto).join("\f"),
        usouOcr: x.usouOcr,
        baixadoEm: new Date(),
      });
      lidos.push({ titulo: a.titulo ?? a.tipoDocumentoNome ?? "arquivo", paginas: x.paginas, ocr: x.usouOcr, truncado: x.truncado });
    } catch (err) {
      log(`edital ${e.id}: arquivo "${a.titulo}" falhou: ${(err as Error).message}`);
    }
  }
  return lidos;
}

/** Ficha resumida de um edital: lê edital e termo de referência com a IA e grava com a página de cada informação. */
export async function gerarFicha(deps: DepsFicha, { editalId, empresaId }: JobEdital): Promise<EstadoFicha> {
  const { db } = deps;
  const e = await editalParaFicha(db, editalId);
  if (!e) return "ignorado";
  if (await fichaExiste(db, editalId)) return "existente";
  const arquivos = await lerArquivos(deps, e);
  if (arquivos.length === 0) return "sem-arquivos";

  const { cnaes } = await perfilClassificacao(db, empresaId);
  const { arquivos: escolhidos, parcial } = selecionarPaginas(arquivos, deps.maxCharsEntrada ?? MAX_CHARS_ENTRADA);
  const r = await chamar(deps.ia, {
    finalidade: "ficha",
    modelo: deps.modelo,
    sistema: montarSistemaFicha(cnaes),
    entrada: montarEntradaFicha(e, escolhidos),
    schema: esquemaFicha,
    empresaId,
    maxTokens: 4096,
  });
  await salvarFicha(db, {
    editalId,
    modelo: deps.modelo,
    dados: {
      ...r,
      leitura_parcial: parcial || arquivos.some((a) => a.truncado),
      arquivos: arquivos.map((a) => ({ titulo: a.titulo, paginas: a.paginas.length, ocr: a.ocr })),
    },
  });
  if (r.exigencias.visita_tecnica?.obrigatoria) await deps.enfileirarRanking([{ editalId, empresaId }]);
  return "gerada";
}
