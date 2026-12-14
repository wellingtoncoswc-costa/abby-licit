export interface EditalAlerta {
  id: number;
  nota: number;
  orgao: string | null;
  cidade: string | null;
  uf: string | null;
  objeto: string;
  valor: string | null;
  sigiloso: boolean;
  modalidade: number | null;
  dataEncerramento: Date | null;
  link: string | null;
  /** Uma linha por critério do ranking. */
  motivos: string[];
}

const MODALIDADES: Record<number, string> = { 4: "Concorrência eletrônica", 6: "Pregão eletrônico", 8: "Dispensa", 12: "Credenciamento" };
const MAX_OBJETO = 220;
/** Máximo de editais no resumo diário. */
export const MAX_RESUMO = 5;

/** O Telegram só entende `<`, `>` e `&` como marcação no modo HTML. */
export const escapar = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const cortar = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

const data = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d).replace(",", "") : "sem data";

const valor = (e: EditalAlerta) =>
  e.sigiloso ? "valor sigiloso" : e.valor === null ? "valor não informado" : `R$ ${Number(e.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

const local = (e: EditalAlerta) => [e.cidade, e.uf].filter(Boolean).join("/") || "local não informado";

/** Primeira linha de todo alerta: a marca em minúsculas, como em docs/design/identidade-visual.md. */
const cabecalho = (titulo: string) => `<b>abby licit</b> · ${titulo}`;

function bloco(e: EditalAlerta, n?: number) {
  return [
    `${n ? `<b>${n}.</b> ` : ""}<b>${Math.round(e.nota)}</b> · ${escapar(e.orgao ?? "órgão não informado")} · ${escapar(local(e))}`,
    escapar(cortar(e.objeto, MAX_OBJETO)),
    `${valor(e)} · encerra ${data(e.dataEncerramento)}`,
    e.link ? escapar(e.link) : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function montarResumo(editais: EditalAlerta[], agora: Date): string {
  const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit" }).format(agora);
  return [
    cabecalho(`resumo de ${dia}`),
    ...editais.slice(0, MAX_RESUMO).map((e, i) => bloco(e, i + 1)),
    "Responda <code>detalhes 1</code>, <code>serve 1</code> ou <code>descartar 1</code>.",
  ].join("\n\n");
}

export const montarImediato = (e: EditalAlerta) => [cabecalho("edital com nota alta"), bloco(e)].join("\n\n");

export const montarDispensa = (e: EditalAlerta) => [cabecalho("⚡ dispensa nova"), bloco(e)].join("\n\n");

export const montarPrazo = (e: EditalAlerta, dias: number) =>
  [cabecalho(`📅 encerra em ${dias} ${dias === 1 ? "dia" : "dias"}`), bloco(e)].join("\n\n");

export const montarAvisoSistema = (mensagem: string) => [cabecalho("⚠️ aviso do sistema"), escapar(mensagem)].join("\n\n");

export function montarDetalhes(e: EditalAlerta): string {
  const modalidade = e.modalidade ? (MODALIDADES[e.modalidade] ?? `modalidade ${e.modalidade}`) : "modalidade não informada";
  return [
    cabecalho("detalhes"),
    bloco(e),
    escapar(modalidade),
    e.motivos.map((m) => `• ${escapar(m)}`).join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const TEXTO_AJUDA = [
  cabecalho("comandos"),
  "<code>detalhes N</code>: motivos da nota do edital N do último resumo",
  "<code>serve N</code>: marca o edital N como relevante (avisos de prazo)",
  "<code>descartar N</code>: tira o edital N da lista",
  "<code>ajuda</code>: esta mensagem",
].join("\n");
