import { Queue, type ConnectionOptions, type DefaultJobOptions } from "bullmq";

export const FILAS = {
  coletaPublicadas: "coleta-publicadas",
  coletaPropostas: "coleta-propostas",
  triagem: "triagem",
  classificacao: "classificacao",
  ranking: "ranking",
  ficha: "ficha",
  alerta: "alerta",
  diario: "diario",
} as const;

/** Converte REDIS_URL nas opções do BullMQ (que exige `maxRetriesPerRequest: null` nos workers). */
export function conexaoRedis(url: string): ConnectionOptions {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname.length > 1 ? Number(u.pathname.slice(1)) : undefined,
    maxRetriesPerRequest: null,
  };
}

export const opcoesPadrao: DefaultJobOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 60_000 },
  removeOnComplete: { age: 7 * 86_400, count: 1000 },
  removeOnFail: { age: 30 * 86_400 },
};

export function criarFilas(connection: ConnectionOptions) {
  const nova = (nome: string) => new Queue(nome, { connection, defaultJobOptions: opcoesPadrao });
  return {
    coletaPublicadas: nova(FILAS.coletaPublicadas),
    coletaPropostas: nova(FILAS.coletaPropostas),
    triagem: nova(FILAS.triagem),
    classificacao: nova(FILAS.classificacao),
    ranking: nova(FILAS.ranking),
    ficha: nova(FILAS.ficha),
    alerta: nova(FILAS.alerta),
    diario: nova(FILAS.diario),
  };
}
export type Filas = ReturnType<typeof criarFilas>;

export interface JobClassificacao {
  editalId: number;
  empresaId: number;
}

/** Um job por versão do edital e empresa: o mesmo conteúdo não entra duas vezes (jobId não aceita ":"). */
export async function enfileirarClassificacao(filas: Pick<Filas, "classificacao">, itens: (JobClassificacao & { hash: string })[]) {
  if (itens.length === 0) return;
  await filas.classificacao.addBulk(
    itens.map(({ hash, ...data }) => ({
      name: "classificacao",
      data,
      opts: { jobId: `classificacao-${data.editalId}-${data.empresaId}-${hash.slice(0, 12)}` },
    })),
  );
}

export interface JobRanking {
  editalId: number;
  empresaId: number;
}

export async function enfileirarRanking(filas: Pick<Filas, "ranking">, itens: JobRanking[]) {
  if (itens.length === 0) return;
  await filas.ranking.addBulk(itens.map((d) => ({ name: "ranking", data: d })));
}

/** Sem consumidor até a T13 (ficha) e a T17 (alerta). Um job por edital e empresa: recalcular o ranking não repete. */
export async function enfileirarFicha(filas: Pick<Filas, "ficha">, j: JobRanking) {
  await filas.ficha.add("ficha", j, { jobId: `ficha-${j.editalId}-${j.empresaId}` });
}

export async function enfileirarAlerta(filas: Pick<Filas, "alerta">, j: JobRanking & { nota: number }) {
  await filas.alerta.add("alerta", j, { jobId: `alerta-${j.editalId}-${j.empresaId}` });
}

export interface JobTriagem {
  editalId: number;
}

/** Um job por versão do edital: o mesmo conteúdo não entra duas vezes na fila (jobId não aceita ":"). */
export async function enfileirarTriagem(filas: Pick<Filas, "triagem">, itens: { editalId: number; hash: string }[]) {
  if (itens.length === 0) return;
  await filas.triagem.addBulk(
    itens.map((i) => ({
      name: "triagem",
      data: { editalId: i.editalId } satisfies JobTriagem,
      opts: { jobId: `triagem-${i.editalId}-${i.hash.slice(0, 12)}` },
    })),
  );
}
