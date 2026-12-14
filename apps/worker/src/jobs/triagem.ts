import {
  filtrar,
  itemParaItemNovo,
  objetoGenerico,
  type ClientePncp,
  type Contratacao,
} from "@abby-licit/core";
import { carregarPerfis, editalParaTriagem, salvarTriagem, upsertItens, type Db, type PerfilEmpresa } from "@abby-licit/db";

const CACHE_PERFIS_MS = 5 * 60_000;

export interface DepsTriagem {
  db: Db;
  cliente: Pick<ClientePncp, "listarItens">;
  /** Recebe só quem passou na triagem. */
  enfileirarClassificacao: (itens: { editalId: number; empresaId: number; hash: string }[]) => Promise<void>;
  log?: (msg: string) => void;
  agora?: () => Date;
}

let cache: { em: number; perfis: PerfilEmpresa[] } | null = null;

/** O perfil muda pouco; relê do banco a cada 5 minutos. */
async function perfis(db: Db, agora: number) {
  if (!cache || agora - cache.em > CACHE_PERFIS_MS) cache = { em: agora, perfis: await carregarPerfis(db) };
  return cache.perfis;
}
export const limparCachePerfis = () => (cache = null);

/** Busca e grava os itens quando o objeto é genérico e ainda não os temos. */
async function itensDoEdital(deps: DepsTriagem, e: NonNullable<Awaited<ReturnType<typeof editalParaTriagem>>>) {
  if (!objetoGenerico(e.paraFiltro.objeto) || e.itens.length > 0) return e.itens;
  const b = e.bruto as Contratacao | null;
  if (!b?.orgaoEntidade?.cnpj || !b.anoCompra || !b.sequencialCompra) return e.itens;
  const { itens } = await deps.cliente.listarItens(b.orgaoEntidade.cnpj, b.anoCompra, b.sequencialCompra);
  await upsertItens(deps.db, e.id, itens.map(itemParaItemNovo));
  return itens.map((i) => ({ descricao: i.descricao ?? "" }));
}

/** Triagem de um edital para cada empresa: grava `triagem` e enfileira a classificação de quem passou. */
export async function triarEdital(deps: DepsTriagem, editalId: number) {
  const { db, log = () => {}, agora = () => new Date() } = deps;
  const e = await editalParaTriagem(db, editalId);
  if (!e) return { editalId, passaram: 0, descartados: 0 };
  const lista = await perfis(db, agora().getTime());
  const itens = await itensDoEdital(deps, e);
  const passaram: { editalId: number; empresaId: number; hash: string }[] = [];
  for (const p of lista) {
    const r = filtrar(e.paraFiltro, itens, p, agora());
    await salvarTriagem(db, {
      editalId,
      empresaId: p.empresaId,
      passou: r.passou,
      cnaesPorTermo: r.cnaes,
      motivoDescarte: r.motivo,
    });
    if (r.passou) passaram.push({ editalId, empresaId: p.empresaId, hash: e.hash });
    else log(`edital ${editalId} descartado para a empresa ${p.empresaId}: ${r.motivo}`);
  }
  await deps.enfileirarClassificacao(passaram);
  return { editalId, passaram: passaram.length, descartados: lista.length - passaram.length };
}
