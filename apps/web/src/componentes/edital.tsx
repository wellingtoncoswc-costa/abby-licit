import { CalendarClock, Check, FileText, Newspaper, Package, Landmark, Wrench, X, Zap, ThumbsDown, Trash2, ThumbsUp, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { reais } from "@/lib/formato";
import type { ConfigRanking, Criterio, ValorFeedback } from "@/lib/editais";
import { Badge } from "./ui/outros";
import { Button } from "./ui/button";

const DIA_MS = 86_400_000;
const fuso = { timeZone: "America/Bahia" } as const;

export const dataHora = (iso: string | null) => (iso ? new Intl.DateTimeFormat("pt-BR", { ...fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(",", "") : "sem data");
export const dataCurta = (iso: string | null) => (iso ? new Intl.DateTimeFormat("pt-BR", { ...fuso, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso)) : "—");

/** Prazo até o encerramento. ponytail: dias corridos no chip; a nota do ranking usa dias úteis. */
export function PrazoChip({ data, agora = new Date() }: { data: string | null; agora?: Date }) {
  if (!data) return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="size-3.5" />sem prazo</span>;
  const dias = Math.ceil((new Date(data).getTime() - agora.getTime()) / DIA_MS);
  const texto = dias <= 0 ? `hoje ${dataHora(data).slice(-5)}` : dias === 1 ? "amanhã" : `em ${dias} dias`;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", dias <= 3 ? "font-medium text-warning" : "text-muted-foreground")}>
      <CalendarClock className="size-3.5" />
      {texto}
    </span>
  );
}

const TIPOS: Record<string, { rotulo: string; servico: boolean; equipamento: boolean }> = {
  servico: { rotulo: "serviço", servico: true, equipamento: false },
  equipamento: { rotulo: "equipamento", servico: false, equipamento: true },
  misto: { rotulo: "serviço e equipamento", servico: true, equipamento: true },
};
export function TipoChip({ tipo }: { tipo: string | null }) {
  const t = tipo ? TIPOS[tipo] : undefined;
  if (!t) return null;
  return (
    <Badge className="bg-transparent text-muted-foreground">
      {t.servico && <Wrench className="size-3.5" />}
      {t.equipamento && <Package className="size-3.5" />}
      {t.rotulo}
    </Badge>
  );
}

export function FonteChip({ fonte }: { fonte: "pncp" | "diario" }) {
  const Icone = fonte === "pncp" ? Landmark : Newspaper;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Icone className="size-3.5" />
      {fonte === "pncp" ? "PNCP" : "diário oficial"}
    </span>
  );
}

export const DispensaChip = () => (
  <Badge className="bg-transparent">
    <Zap className="size-3.5" />
    dispensa
  </Badge>
);

export function Valor({ valor, sigiloso }: { valor: string | null; sigiloso: boolean }) {
  if (sigiloso || valor === null) return <span className="text-sm italic text-muted-foreground">valor sigiloso</span>;
  return <span className="text-sm tabular-nums">{reais(valor)}</span>;
}

/** Ponto de 8 px antes do título dos editais que chegaram desde a última visita. */
export const PontoNovo = () => <span role="img" aria-label="novo" className="mt-1.5 inline-block size-2 shrink-0 rounded-full bg-accent" />;

const ROTULOS: Record<string, string> = { encaixe: "Encaixe nos CNAEs", me_epp: "Benefício ME/EPP", distancia: "Distância", valor: "Valor", prazo: "Prazo para preparar", documentos: "Documentos" };
const ORDEM = Object.keys(ROTULOS);

/** Uma linha com o motivo; aberto, as barras dos seis critérios com peso e nota. */
export function MotivoRanking({ motivo, criterios, pesos, aberto: inicial = false }: { motivo?: string | null; criterios: Record<string, Criterio>; pesos: ConfigRanking["pesos"]; aberto?: boolean }) {
  const [aberto, setAberto] = useState(inicial);
  const linhas = ORDEM.filter((k) => criterios[k]).map((k) => ({ k, c: criterios[k]! }));
  return (
    <div>
      {motivo !== undefined && <p className="text-sm text-muted-foreground">{motivo ?? "Sem motivo registrado."}</p>}
      <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary">
        <ChevronDown className={cn("size-3.5 transition-transform", aberto && "rotate-180")} />
        {aberto ? "Ocultar critérios" : "Ver critérios"}
      </button>
      {aberto && (
        <ul className="mt-2 space-y-3">
          {linhas.map(({ k, c }) => (
            <li key={k} data-criterio={k}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{ROTULOS[k]}</span>
                <span className="tabular-nums text-xs text-muted-foreground">
                  {c.ignorado ? "fora da soma" : `peso ${pesos[k] ?? 0} · ${Math.round(c.nota * 100)}%`}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className={cn("h-full rounded-full bg-primary", c.ignorado && "opacity-30")} style={{ width: `${Math.round(c.nota * 100)}%` }} />
              </div>
              <p className={cn("mt-1 text-xs", c.alerta ? "text-warning" : "text-muted-foreground")}>{c.motivo}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BotoesFeedback({ atual, onMarcar, grande = false }: { atual: ValorFeedback | null; onMarcar: (v: ValorFeedback) => void; grande?: boolean }) {
  const botoes: { valor: ValorFeedback; rotulo: string; Icone: typeof Check }[] = [
    { valor: "serve", rotulo: "Serve", Icone: ThumbsUp },
    { valor: "nao_serve", rotulo: "Não serve", Icone: ThumbsDown },
    { valor: "descartado", rotulo: "Descartar", Icone: Trash2 },
  ];
  return (
    <div className="flex gap-1" role="group" aria-label="Feedback">
      {botoes.map(({ valor, rotulo, Icone }) => (
        <Button
          key={valor}
          variant={atual === valor ? "secondary" : "ghost"}
          size={grande ? "default" : "icon"}
          className={grande ? "" : "size-11"}
          aria-label={rotulo}
          aria-pressed={atual === valor}
          onClick={(ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            onMarcar(valor);
          }}
        >
          <Icone />
          {grande && rotulo}
        </Button>
      ))}
    </div>
  );
}

/** PDF aberto pelo visualizador nativo do navegador, na página pedida. ponytail: sem busca no texto (pdf.js se fizer falta). */
export function VisualizadorPdf({ arquivoId, titulo, pagina, onFechar }: { arquivoId: number; titulo: string; pagina: number; onFechar: () => void }) {
  useEffect(() => {
    const aoApertar = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", aoApertar);
    return () => window.removeEventListener("keydown", aoApertar);
  }, [onFechar]);
  return (
    <div role="dialog" aria-label={`PDF: ${titulo}`} className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l bg-card shadow-xl lg:w-3/5">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
        <p className="min-w-0 truncate text-sm font-medium">{titulo} · p. {pagina}</p>
        <Button variant="ghost" size="icon" aria-label="Fechar PDF" onClick={onFechar}><X /></Button>
      </div>
      <iframe key={`${arquivoId}-${pagina}`} title={titulo} src={`/api/arquivos/${arquivoId}#page=${pagina}`} className="min-h-0 flex-1" />
    </div>
  );
}

/** Origem de um campo da IA: abre o PDF na página. */
export function CitacaoPagina({ pagina, onAbrir }: { pagina: number; onAbrir: () => void }) {
  return (
    <button type="button" onClick={onAbrir} className="inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium text-primary hover:underline" aria-label={`Abrir o edital na página ${pagina}`}>
      <FileText className="size-3.5" />
      p. {pagina}
    </button>
  );
}
