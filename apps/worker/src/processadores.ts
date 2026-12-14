import { ClientePncp, diaDe, type Config, type DepsIa } from "@abby-licit/core";
import { configuracaoDeColeta, type Db } from "@abby-licit/db";
import { enfileirarAlerta, enfileirarClassificacao, enfileirarFicha, enfileirarRanking, enfileirarTriagem, type Filas } from "./filas.js";
import { dataLocal, janelaPadrao } from "./janela.js";
import type { DepsClassificacao } from "./jobs/classificacao.js";
import type { DepsDiario } from "./jobs/diario.js";
import type { DepsFicha } from "./jobs/ficha.js";
import type { DepsRanking } from "./jobs/ranking.js";
import type { DepsTriagem } from "./jobs/triagem.js";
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

export function criarDeps(db: Db, filas: Filas, log: (m: string) => void = console.log, cliente = new ClientePncp({ log })): DepsColeta {
  return {
    db,
    cliente,
    enfileirarTriagem: (itens) => enfileirarTriagem(filas, itens),
    log,
  };
}

export function criarDepsTriagem(db: Db, filas: Filas, cliente: DepsTriagem["cliente"], log: (m: string) => void = console.log): DepsTriagem {
  return { db, cliente, enfileirarClassificacao: (itens) => enfileirarClassificacao(filas, itens), log };
}

export function criarDepsClassificacao(db: Db, filas: Filas, ia: DepsIa, modelo: string, log: (m: string) => void = console.log): DepsClassificacao {
  return {
    db,
    ia,
    modelo,
    enfileirarRanking: (itens) => enfileirarRanking(filas, itens),
    // jobId com o dia do reagendamento: o job original ainda ocupa o id sem o dia.
    adiar: async (d, atrasoMs, prioridade) => {
      const dia = diaDe(new Date(Date.now() + atrasoMs), "America/Bahia");
      await filas.classificacao.add("classificacao", d, {
        delay: atrasoMs,
        priority: prioridade,
        jobId: `classificacao-${d.editalId}-${d.empresaId}-adiado-${dia}`,
      });
    },
    log,
  };
}

export function criarDepsFicha(
  db: Db,
  filas: Filas,
  ia: DepsIa,
  modelo: string,
  armazenamento: DepsFicha["armazenamento"],
  cliente: DepsFicha["cliente"],
  log: (m: string) => void = console.log,
): DepsFicha {
  return { db, ia, modelo, armazenamento, cliente, enfileirarRanking: (itens) => enfileirarRanking(filas, itens), log };
}

export function criarDepsDiario(
  db: Db,
  filas: Filas,
  ia: DepsIa | null,
  modelo: string,
  armazenamento: DepsDiario["armazenamento"],
  log: (m: string) => void = console.log,
): DepsDiario {
  return { db, ia, modelo, armazenamento, enfileirarTriagem: (itens) => enfileirarTriagem(filas, itens), log };
}

export function criarDepsRanking(db: Db, filas: Filas, log: (m: string) => void = console.log): DepsRanking {
  return { db, enfileirarFicha: (j) => enfileirarFicha(filas, j), enfileirarAlerta: (j) => enfileirarAlerta(filas, j), log };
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
