import type { z } from "zod";
import { ErroIa, hojeDe, lerResposta, montarParams, usoDe, type DepsIa, type PedidoIa } from "./cliente.js";
import { avisarTeto, ErroTetoIa, podeGastar } from "./orcamento.js";
import { calcularCusto } from "./precos.js";

export type PedidoLote<T> = Omit<PedidoIa<T>, "entrada"> & {
  /** `id` identifica o item no resultado (`custom_id` do lote). */
  itens: { id: string; entrada: string }[];
};

/** Envia os itens em um lote (metade do preço, resposta em até 24 h) e devolve o id do lote. */
export async function enviarLote<T>(deps: DepsIa, p: PedidoLote<T>): Promise<string> {
  const o = await podeGastar(deps.armazem, p.empresaId, p.estimativaUsd);
  if (!o.pode) throw new ErroTetoIa(o.gasto, o.teto);
  const lote = await deps.sdk.messages.batches.create({
    requests: p.itens.map((i) => ({ custom_id: i.id, params: montarParams({ ...p, entrada: i.entrada }) })),
  });
  return lote.id;
}

export type ResultadoItemLote<T> = { id: string; dados: T } | { id: string; erro: string };

/**
 * Lê o lote: devolve `null` enquanto não terminou. Cada item é validado e grava `chamada_ia`
 * com o custo de lote. Chamar de novo grava de novo; o chamador lê um lote uma vez só.
 */
export async function lerLote<T>(
  deps: DepsIa,
  loteId: string,
  p: { finalidade: PedidoIa<T>["finalidade"]; modelo: string; schema: z.ZodType<T>; empresaId: number },
): Promise<ResultadoItemLote<T>[] | null> {
  const { sdk, armazem } = deps;
  if ((await sdk.messages.batches.retrieve(loteId)).processing_status !== "ended") return null;
  const saida: ResultadoItemLote<T>[] = [];
  for await (const linha of await sdk.messages.batches.results(loteId)) {
    const base = { empresaId: p.empresaId, finalidade: p.finalidade, modelo: p.modelo, duracaoMs: null };
    const msg = linha.result.type === "succeeded" ? linha.result.message : undefined;
    if (!msg) {
      const erro = `item do lote ${linha.result.type}`;
      await armazem.registrar({ ...base, uso: { entrada: 0, saida: 0, cacheLido: 0, cacheCriado: 0 }, custoUsd: "0.000000", sucesso: false, erro });
      saida.push({ id: linha.custom_id, erro });
      continue;
    }
    const uso = usoDe(msg);
    try {
      const dados = lerResposta(msg, p.schema);
      await armazem.registrar({ ...base, uso, custoUsd: calcularCusto(p.modelo, uso, true), sucesso: true });
      saida.push({ id: linha.custom_id, dados });
    } catch (e) {
      const erro = e instanceof ErroIa ? e.message : String(e);
      await armazem.registrar({ ...base, uso, custoUsd: calcularCusto(p.modelo, uso, true), sucesso: false, erro });
      saida.push({ id: linha.custom_id, erro });
    }
  }
  await avisarTeto(armazem, p.empresaId, hojeDe(deps));
  return saida;
}
