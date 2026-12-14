import { sugerirTermos } from "@abby-licit/core";
import { amostrasDeFeedback, gravarSugestao, type Db } from "@abby-licit/db";

/** Lê os "serve" e "não serve" e grava, por CNAE, os termos que valem uma sugestão. Recusadas e aceitas não voltam. */
export async function gerarSugestoes(db: Db) {
  let gravadas = 0;
  for (const a of await amostrasDeFeedback(db)) {
    const { excluir, incluir } = sugerirTermos(a);
    for (const [tipo, lista] of [["excluir", excluir], ["incluir", incluir]] as const) {
      for (const s of lista) {
        await gravarSugestao(db, { empresaCnaeId: a.empresaCnaeId, tipo, termo: s.termo, evidencias: s.evidencias });
        gravadas++;
      }
    }
  }
  return { gravadas };
}
