import { ClientePncp, type Config } from "@abby-licit/core";
import { configuracaoDeColeta, type Db } from "@abby-licit/db";
import { enfileirarTriagem, type Filas } from "./filas.js";
import { dataLocal, janelaPadrao } from "./janela.js";
import { coletarPropostas, coletarPublicadas, type DepsColeta } from "./jobs/coleta.js";

export interface DadosPublicadas {
  /** AAAA-MM-DD; sem eles vale a janela padrão (ontem e hoje). */
  de?: string;
  ate?: string;
}
export interface DadosPropostas {
  grupo: "dispensas" | "outras";
}

const DISPENSA = 8;

export function criarDeps(db: Db, filas: Filas, log: (m: string) => void = console.log): DepsColeta {
  return {
    db,
    cliente: new ClientePncp({ log }),
    enfileirarTriagem: (itens) => enfileirarTriagem(filas, itens),
    log,
  };
}

export async function processarPublicadas(deps: DepsColeta, dados: DadosPublicadas, fuso: Config["FUSO"], agora = new Date()) {
  const padrao = janelaPadrao(agora, fuso);
  const de = dados.de ? new Date(`${dados.de}T00:00:00Z`) : padrao.de;
  const ate = dados.ate ? new Date(`${dados.ate}T00:00:00Z`) : padrao.ate;
  const { modalidades } = await configuracaoDeColeta(deps.db);
  return coletarPublicadas(deps, { de, ate, modalidades });
}

export async function processarPropostas(deps: DepsColeta, dados: DadosPropostas, fuso: Config["FUSO"], agora = new Date()) {
  const { modalidades } = await configuracaoDeColeta(deps.db);
  const escolhidas = modalidades.filter((m) => (dados.grupo === "dispensas" ? m === DISPENSA : m !== DISPENSA));
  if (escolhidas.length === 0) return null;
  return coletarPropostas(deps, { ate: dataLocal(agora, fuso), modalidades: escolhidas });
}
