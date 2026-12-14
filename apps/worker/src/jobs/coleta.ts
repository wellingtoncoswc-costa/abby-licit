import {
  classificarOrgao,
  contratacaoParaEdital,
  dataPncp,
  type ClientePncp,
  type FalhaPagina,
  type RegistroInvalido,
} from "@abby-licit/core";
import {
  codigosMunicipio,
  marcarPropostaAberta,
  registrarExecucaoColeta,
  upsertEdital,
  type Db,
} from "@abby-licit/db";

export type ClienteColeta = Pick<ClientePncp, "publicadas" | "propostasAbertas">;

export interface DepsColeta {
  db: Db;
  cliente: ClienteColeta;
  /** Recebe só o que é novo ou mudou. */
  enfileirarTriagem: (itens: { editalId: number; hash: string }[]) => Promise<void>;
  log?: (msg: string) => void;
}

export interface ResumoColeta {
  execucaoId: number;
  paginas: number;
  novos: number;
  atualizados: number;
  iguais: number;
  invalidos: number;
  falhas: number;
  sucesso: boolean;
}

const MAX_DETALHES = 20;

interface Consulta {
  tipoJob: "publicadas" | "propostas";
  parametros: Record<string, unknown>;
  modalidades: number[];
  buscar: (modalidade: number) => ReturnType<ClienteColeta["publicadas"]>;
  aoGravar?: (ids: number[]) => Promise<void>;
}

/** Roda a consulta em cada modalidade, grava e registra uma única `execucao_coleta` com o total. */
async function coletar(deps: DepsColeta, c: Consulta): Promise<ResumoColeta> {
  const { db, log = () => {} } = deps;
  const inicio = Date.now();
  const ibgeConhecidos = await codigosMunicipio(db);
  const total = { paginas: 0, novos: 0, atualizados: 0, iguais: 0 };
  const paginasFalhas: FalhaPagina[] = [];
  const invalidos: RegistroInvalido[] = [];
  const falhasGravacao: { chave: string; erro: string }[] = [];
  const paraTriagem: { editalId: number; hash: string }[] = [];
  const todosIds: number[] = [];

  // Uma modalidade por vez: o PNCP não é consultado em paralelo.
  for (const modalidade of c.modalidades) {
    const r = await c.buscar(modalidade);
    log(`modalidade ${modalidade}: ${r.registros.length} registros em ${r.paginasLidas} páginas`);
    total.paginas += r.paginasLidas;
    paginasFalhas.push(...r.falhas);
    invalidos.push(...r.invalidos);

    for (const registro of r.registros) {
      try {
        const { edital, orgao } = contratacaoParaEdital(registro);
        // A FK de município recusa códigos que a tabela não tem; sem o município o edital ainda vale.
        if (edital.municipioIbge !== null && !ibgeConhecidos.has(edital.municipioIbge)) edital.municipioIbge = null;
        const { id, resultado } = await upsertEdital(db, edital, {
          ...orgao,
          tipo: classificarOrgao(orgao),
          municipioIbge: edital.municipioIbge,
          uf: edital.uf,
        });
        todosIds.push(id);
        if (resultado === "igual") total.iguais++;
        else {
          if (resultado === "novo") total.novos++;
          else total.atualizados++;
          paraTriagem.push({ editalId: id, hash: edital.hashConteudo });
        }
      } catch (e) {
        falhasGravacao.push({ chave: registro.numeroControlePNCP, erro: e instanceof Error ? e.message : String(e) });
      }
    }
  }

  await c.aoGravar?.(todosIds);
  await deps.enfileirarTriagem(paraTriagem);

  const temFalha = paginasFalhas.length + invalidos.length + falhasGravacao.length > 0;
  const execucaoId = await registrarExecucaoColeta(db, {
    fonte: "pncp",
    tipoJob: c.tipoJob,
    parametros: c.parametros,
    paginas: total.paginas,
    novos: total.novos,
    atualizados: total.atualizados,
    falhas: temFalha
      ? {
          paginas: paginasFalhas,
          invalidos: invalidos.slice(0, MAX_DETALHES),
          totalInvalidos: invalidos.length,
          gravacao: falhasGravacao.slice(0, MAX_DETALHES),
          totalGravacao: falhasGravacao.length,
        }
      : null,
    duracaoMs: Date.now() - inicio,
    // Falha total (nenhuma página lida) é a que importa para o alerta de coleta parada.
    sucesso: total.paginas > 0,
  });
  return { execucaoId, ...total, invalidos: invalidos.length, falhas: paginasFalhas.length + falhasGravacao.length, sucesso: total.paginas > 0 };
}

/** Contratações publicadas entre `de` e `ate` (datas civis), nas modalidades dadas. */
export function coletarPublicadas(deps: DepsColeta, o: { de: Date; ate: Date; modalidades: number[] }) {
  return coletar(deps, {
    tipoJob: "publicadas",
    parametros: { de: dataPncp(o.de), ate: dataPncp(o.ate), modalidades: o.modalidades },
    modalidades: o.modalidades,
    buscar: (m) => deps.cliente.publicadas(o.de, o.ate, m),
  });
}

/** Contratações com propostas em aberto até `ate`; marca cada uma como vista agora. */
export function coletarPropostas(deps: DepsColeta, o: { ate: Date; modalidades: number[] }) {
  return coletar(deps, {
    tipoJob: "propostas",
    parametros: { ate: dataPncp(o.ate), modalidades: o.modalidades },
    modalidades: o.modalidades,
    buscar: (m) => deps.cliente.propostasAbertas(o.ate, m),
    aoGravar: (ids) => marcarPropostaAberta(deps.db, ids),
  });
}
