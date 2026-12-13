import { useQuery } from "@tanstack/react-query";
import { BarraSalvar } from "@/componentes/BarraSalvar";
import { Carregando, ErroCard } from "@/componentes/estados";
import { Input } from "@/componentes/ui/input";
import { api } from "@/lib/api";
import { useConfiguracao, useSalvar } from "@/lib/dados";
import { dolares } from "@/lib/formato";
import { pegar, useRascunho } from "@/lib/rascunho";
import type { Configuracao } from "@/lib/tipos";
import { cn } from "@/lib/utils";
import { Campo, dinheiroOuNulo, Marcar } from "./Campo";

export default function Custo() {
  const q = useConfiguracao();
  const gasto = useQuery({ queryKey: ["custo"], queryFn: () => api<{ hojeUsd: string; mesUsd: string }>("/custo") });
  const salvar = useSalvar<Configuracao>("/configuracao", "configuracao");
  const r = useRascunho(q.data);
  if (q.isPending) return <Carregando />;
  if (!r.valor) return <ErroCard onRepetir={() => q.refetch()} />;
  const c = r.valor;
  const teto = Number(q.data?.tetoCustoIaDia ?? 0);
  const hoje = Number(gasto.data?.hojeUsd ?? 0);
  const pct = teto > 0 ? (hoje / teto) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="max-w-xs">
        <Campo rotulo="Teto diário de IA (US$)" id="teto">
          <Input id="teto" inputMode="decimal" value={c.tetoCustoIaDia} onChange={(e) => r.mudar({ tetoCustoIaDia: dinheiroOuNulo(e.target.value) ?? "0" })} />
        </Campo>
      </div>
      <Marcar rotulo="Classificar em lote (mais barato, resultado em horas) quando não for urgente" marcado={c.usarLote} onChange={(v) => r.mudar({ usarLote: v })} />
      <div>
        <p className="mb-1 flex justify-between text-sm">
          <span>Gasto de hoje</span>
          <span className="tabular-nums">{gasto.data ? `${dolares(gasto.data.hojeUsd)} de ${dolares(teto)}` : "…"}</span>
        </p>
        <div className="h-2 rounded bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Gasto de IA hoje">
          <div className={cn("h-full rounded", pct >= 100 ? "bg-critical" : pct >= 80 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(pct, 100)}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground tabular-nums">No mês: {gasto.data ? dolares(gasto.data.mesUsd) : "…"}</p>
      </div>
      <BarraSalvar sujo={r.sujo} salvando={salvar.isPending} onDescartar={r.descartar} onSalvar={() => salvar.mutate(pegar(c, ["tetoCustoIaDia", "usarLote"]))} />
    </div>
  );
}
