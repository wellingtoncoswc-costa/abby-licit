import { CNAES_EXEMPLO } from "@abby-licit/core";
import type { Db } from "../cliente.js";
import { cnaeTermo, configuracao, empresa, empresaCnae, fonteDiario } from "../schema/index.js";

const ITABELA_IBGE = 2914653;
const NOME = "Empresa de exemplo";

/** Empresa fictícia em Itabela com os CNAEs de exemplo; não faz nada se ela já existir. Exige os municípios semeados. */
export async function semearExemplo(db: Db) {
  const ja = await db.query.empresa.findFirst({ where: (t, { eq }) => eq(t.razaoSocial, NOME) });
  if (ja) return ja.id;

  return db.transaction(async (tx) => {
    const [e] = await tx
      .insert(empresa)
      .values({ razaoSocial: NOME, porte: "ME", municipioBaseIbge: ITABELA_IBGE, raioKm: 150 })
      .returning({ id: empresa.id });
    const empresaId = e!.id;
    await tx.insert(configuracao).values({ empresaId });
    // Itabela lê o Portal da Transparência da IMAP pela API (o site do diário proíbe robôs); ver docs/diarios/itabela.md.
    await tx.insert(fonteDiario).values({
      empresaId,
      municipioIbge: ITABELA_IBGE,
      url: "https://transparencia.itabela.ba.gov.br",
      formato: "imap-transparencia",
      codigoOrgao: "1686",
    });

    for (const [i, c] of CNAES_EXEMPLO.entries()) {
      const [cnae] = await tx
        .insert(empresaCnae)
        .values({
          empresaId,
          codigo: c.codigo,
          descricao: c.descricao,
          tipo: c.tipo,
          principal: i === 0,
          exigeCompra: c.exigeCompra ?? false,
        })
        .returning({ id: empresaCnae.id });
      const termos = [
        ...c.incluir.map((termo) => ({ termo, tipo: "incluir" as const })),
        ...c.excluir.map((termo) => ({ termo, tipo: "excluir" as const })),
      ];
      await tx
        .insert(cnaeTermo)
        .values(termos.map((t) => ({ ...t, empresaCnaeId: cnae!.id, origem: "seed" as const })));
    }
    return empresaId;
  });
}
