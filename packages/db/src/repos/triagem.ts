import { eq } from "drizzle-orm";
import type { EditalParaFiltro, PerfilFiltro } from "@abby-licit/core";
import type { Db } from "../cliente.js";
import { cnaeTermo, configuracao, edital, editalItem, empresa, empresaCnae, municipio, orgao, triagem } from "../schema/index.js";

export type PerfilEmpresa = PerfilFiltro & { empresaId: number };

/** Perfil de triagem de cada empresa com configuração: filtros, cidade base e CNAEs com termos ativos. */
export async function carregarPerfis(db: Db): Promise<PerfilEmpresa[]> {
  const base = await db
    .select({ e: empresa, c: configuracao, m: municipio })
    .from(empresa)
    .innerJoin(configuracao, eq(configuracao.empresaId, empresa.id))
    .leftJoin(municipio, eq(municipio.codigoIbge, empresa.municipioBaseIbge));
  const cnaes = await db.select().from(empresaCnae);
  const termos = await db.select().from(cnaeTermo).where(eq(cnaeTermo.ativo, true));
  return base.map(({ e, c, m }) => ({
    empresaId: e.id,
    modalidades: c.modalidades,
    esferas: c.esferas,
    tiposOrgao: c.tiposOrgao,
    valorMin: e.valorMin,
    valorMax: e.valorMax,
    base: { latitude: m?.latitude ?? null, longitude: m?.longitude ?? null },
    raioKm: e.raioKm,
    atendeFora: e.atendeFora,
    cnaes: cnaes
      .filter((x) => x.empresaId === e.id)
      .map((x) => {
        const meus = termos.filter((t) => t.empresaCnaeId === x.id);
        return {
          codigo: x.codigo,
          descricao: x.descricao,
          tipo: x.tipo,
          exigeCompra: x.exigeCompra,
          incluir: meus.filter((t) => t.tipo === "incluir").map((t) => t.termo),
          excluir: meus.filter((t) => t.tipo === "excluir").map((t) => t.termo),
        };
      }),
  }));
}

/** O edital no formato do filtro, mais o que o job precisa para buscar itens. */
export async function editalParaTriagem(db: Db, editalId: number) {
  const [linha] = await db
    .select({ e: edital, o: orgao, m: municipio })
    .from(edital)
    .leftJoin(orgao, eq(orgao.id, edital.orgaoId))
    .leftJoin(municipio, eq(municipio.codigoIbge, edital.municipioIbge))
    .where(eq(edital.id, editalId));
  if (!linha) return null;
  const { e, o, m } = linha;
  const itens = await db.select({ descricao: editalItem.descricao }).from(editalItem).where(eq(editalItem.editalId, editalId));
  const paraFiltro: EditalParaFiltro = {
    modalidade: e.modalidade,
    objeto: e.objeto,
    informacaoComplementar: e.informacaoComplementar,
    valorEstimado: e.valorEstimado,
    sigiloso: e.sigiloso,
    dataEncerramento: e.dataEncerramento,
    orgao: o ? { esfera: o.esfera, tipo: o.tipo } : null,
    municipio: m ? { latitude: m.latitude, longitude: m.longitude } : null,
  };
  return { id: e.id, hash: e.hashConteudo, bruto: e.bruto, paraFiltro, itens };
}

export type TriagemNova = typeof triagem.$inferInsert;

export async function salvarTriagem(db: Db, t: TriagemNova) {
  await db
    .insert(triagem)
    .values(t)
    .onConflictDoUpdate({
      target: [triagem.editalId, triagem.empresaId],
      set: { passou: t.passou, cnaesPorTermo: t.cnaesPorTermo, motivoDescarte: t.motivoDescarte ?? null, atualizadoEm: new Date() },
    });
}
