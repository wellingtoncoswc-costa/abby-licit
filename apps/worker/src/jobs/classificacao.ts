import {
  chamar,
  enviarLote,
  ErroTetoIa,
  esquemaClassificacao,
  hashEntrada,
  lerLote,
  montarEntrada,
  montarSistema,
  type DepsIa,
  type EditalParaPrompt,
} from "@abby-licit/core";
import {
  editalParaClassificacao,
  existeClassificacao,
  lotesPendentes,
  marcarLoteLido,
  perfilClassificacao,
  registrarLote,
  salvarClassificacao,
  type Db,
} from "@abby-licit/db";

const DISPENSA = 8;
const DIAS_UTEIS_URGENTE = 3;
const DIA_MS = 86_400_000;
const BAHIA_MS = 3 * 3_600_000; // UTC-3 fixo, sem horário de verão desde 2019
const MODALIDADES: Record<number, string> = { 4: "Concorrência eletrônica", 6: "Pregão eletrônico", 8: "Dispensa", 12: "Credenciamento" };

export interface DepsClassificacao {
  db: Db;
  ia: DepsIa;
  /** `IA_MODELO_TRIAGEM`. */
  modelo: string;
  enfileirarRanking: (itens: { editalId: number; empresaId: number }[]) => Promise<void>;
  /** Reagenda o job para depois da meia-noite; `prioridade` menor roda antes. */
  adiar: (dados: { editalId: number; empresaId: number }, atrasoMs: number, prioridade: number) => Promise<void>;
  log?: (msg: string) => void;
  agora?: () => Date;
}

export type EstadoClassificacao = "ignorado" | "reaproveitada" | "classificada" | "em-lote" | "adiado";

/** Dias úteis (seg a sex, sem feriados) entre `de` e `ate`, contando o dia de `ate`. */
export function diasUteisAte(de: Date, ate: Date): number {
  if (ate <= de) return 0;
  let n = 0;
  for (let t = de.getTime() + DIA_MS; t < ate.getTime() + DIA_MS; t += DIA_MS) {
    const dia = new Date(t - BAHIA_MS).getUTCDay();
    if (dia !== 0 && dia !== 6) n++;
  }
  return n;
}

/** Dispensa, ou encerramento em até 3 dias úteis: não espera o lote (que leva até 24 h). */
export function ehUrgente(modalidade: number | null, encerramento: Date | null, agora: Date) {
  return modalidade === DISPENSA || (encerramento !== null && diasUteisAte(agora, encerramento) <= DIAS_UTEIS_URGENTE);
}

/** Milissegundos até 00:01 de amanhã em Bahia. */
export function msAteMeiaNoite(agora: Date) {
  const local = agora.getTime() - BAHIA_MS;
  return (Math.floor(local / DIA_MS) + 1) * DIA_MS + 60_000 - local;
}

const dinheiro = (v: string | null) => (v === null ? null : `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);

async function guardar(deps: DepsClassificacao, editalId: number, empresaId: number, hash: string, r: ReturnType<typeof esquemaClassificacao>["_output"]) {
  await salvarClassificacao(deps.db, {
    editalId,
    empresaId,
    hashEntrada: hash,
    cnaes: r.cnaes,
    tipo: r.tipo,
    loteMisto: r.lote_misto,
    motivo: r.motivo,
    modelo: deps.modelo,
  });
  await deps.enfileirarRanking([{ editalId, empresaId }]);
}

/** Classifica um edital para uma empresa: reaproveita pelo hash, senão chama a IA (direto ou em lote). */
export async function classificarEdital(deps: DepsClassificacao, { editalId, empresaId }: { editalId: number; empresaId: number }): Promise<EstadoClassificacao> {
  const { db, log = () => {}, agora = () => new Date() } = deps;
  const [e, perfil] = await Promise.all([editalParaClassificacao(db, editalId), perfilClassificacao(db, empresaId)]);
  if (!e || perfil.cnaes.length === 0) return "ignorado";

  const prompt: EditalParaPrompt = {
    orgao: e.orgao,
    local: e.local,
    modalidade: MODALIDADES[e.modalidade ?? 0] ?? "não informada",
    valor: dinheiro(e.valorEstimado),
    objeto: e.objeto,
    informacaoComplementar: e.informacaoComplementar,
    itens: e.itens,
  };
  const hash = hashEntrada(prompt, perfil.cnaes);
  if (await existeClassificacao(db, editalId, empresaId, hash)) {
    await deps.enfileirarRanking([{ editalId, empresaId }]);
    return "reaproveitada";
  }

  const pedido = {
    finalidade: "classificacao" as const,
    modelo: deps.modelo,
    sistema: montarSistema(perfil.cnaes),
    schema: esquemaClassificacao(perfil.cnaes),
    empresaId,
  };
  const t0 = agora();
  try {
    if (!ehUrgente(e.modalidade, e.dataEncerramento, t0) && perfil.usarLote) {
      // ponytail: um lote por edital (50% mais barato, sem agrupar); agrupar em lotes maiores se o volume pedir.
      const loteId = await enviarLote(deps.ia, { ...pedido, itens: [{ id: `${editalId}`, entrada: montarEntrada(prompt) }] });
      await registrarLote(db, { loteId, empresaId, editalId, finalidade: "classificacao", modelo: deps.modelo, hashEntrada: hash });
      return "em-lote";
    }
    await guardar(deps, editalId, empresaId, hash, await chamar(deps.ia, { ...pedido, entrada: montarEntrada(prompt) }));
    return "classificada";
  } catch (erro) {
    if (!(erro instanceof ErroTetoIa)) throw erro;
    // Quem encerra antes roda primeiro quando o teto voltar: prioridade = horas até o encerramento.
    const horas = e.dataEncerramento ? Math.max(1, Math.ceil((e.dataEncerramento.getTime() - t0.getTime()) / 3_600_000)) : 1_000_000;
    log(`teto de IA atingido: edital ${editalId} adiado para depois da meia-noite`);
    await deps.adiar({ editalId, empresaId }, msAteMeiaNoite(t0), Math.min(horas, 2_000_000));
    return "adiado";
  }
}

/** Lê os lotes que já terminaram, grava as classificações e marca como lidos. */
export async function recolherLotes(deps: DepsClassificacao) {
  const { db, log = () => {} } = deps;
  let lidos = 0;
  for (const lote of await lotesPendentes(db)) {
    const { cnaes } = await perfilClassificacao(db, lote.empresaId);
    if (cnaes.length === 0) {
      await marcarLoteLido(db, lote.id);
      continue;
    }
    const schema = esquemaClassificacao(cnaes);
    const itens = await lerLote(deps.ia, lote.loteId, { finalidade: "classificacao", modelo: lote.modelo, schema, empresaId: lote.empresaId });
    if (itens === null) continue;
    const item = itens[0];
    if (item && "dados" in item) await guardar(deps, lote.editalId, lote.empresaId, lote.hashEntrada, item.dados);
    else log(`lote ${lote.loteId} sem resultado válido: ${item && "erro" in item ? item.erro : "vazio"}`);
    await marcarLoteLido(db, lote.id);
    lidos++;
  }
  return { lidos };
}
