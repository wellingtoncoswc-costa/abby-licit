import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Carregando, ErroCard } from "@/componentes/estados";
import { dataHora } from "@/componentes/edital";
import { Card } from "@/componentes/ui/outros";
import { dolares } from "@/lib/formato";
import { useSaude } from "@/lib/editais";
import { Titulo } from "./Simples";

const Numero = ({ rotulo, valor }: { rotulo: string; valor: string }) => (
  <Card>
    <p className="text-xs font-medium text-muted-foreground">{rotulo}</p>
    <p className="mt-1 text-xl font-semibold tabular-nums">{valor}</p>
  </Card>
);

export default function Saude() {
  const q = useSaude();
  if (q.isPending) return <><Titulo>Saúde</Titulo><Carregando linhas={4} /></>;
  if (q.isError || !q.data) return <><Titulo>Saúde</Titulo><ErroCard onRepetir={() => q.refetch()} /></>;
  const s = q.data;
  const ultimaOk = s.coletas.find((c) => c.sucesso);
  const diariosComFalha = s.diarios.filter((d) => d.falhasSeguidas > 0).length;
  const maior = Math.max(0.000001, ...s.custo.porDia.map((d) => Number(d.usd)));
  return (
    <div className="space-y-6">
      <Titulo>Saúde</Titulo>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Última coleta bem-sucedida" valor={ultimaOk ? dataHora(ultimaOk.criado_em) : "nenhuma"} />
        <Numero rotulo="Diários com falha" valor={String(diariosComFalha)} />
        <Numero rotulo="Custo de IA hoje" valor={`${dolares(s.custo.hojeUsd)} de ${dolares(s.custo.tetoDiaUsd)}`} />
        <Numero rotulo="Alertas enviados hoje" valor={String(s.alertasEnviadosHoje)} />
      </div>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Últimas coletas</h2>
        {s.coletas.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma coleta registrada.</p> : (
          <ul className="divide-y text-sm">
            {s.coletas.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="inline-flex items-center gap-2">
                  {c.sucesso ? <CheckCircle2 className="size-4 text-success" aria-label="sucesso" /> : <XCircle className="size-4 text-critical" aria-label="falhou" />}
                  {c.fonte} · {c.tipo_job} · {dataHora(c.criado_em)}
                </span>
                <span className="tabular-nums text-muted-foreground">{c.novos} novos, {c.atualizados} atualizados{c.duracao_ms ? ` · ${Math.round(c.duracao_ms / 1000)} s` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Diários oficiais</h2>
        {s.diarios.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum diário cadastrado.</p> : (
          <ul className="divide-y text-sm">
            {s.diarios.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{d.cidade ?? d.url}{!d.ativo && " (inativo)"}</span>
                <span className="tabular-nums text-muted-foreground">
                  última edição {d.ultimaEdicaoEm ? dataHora(d.ultimaEdicaoEm) : "nenhuma"} · {d.falhasSeguidas > 0 ? <span className="text-warning">{d.falhasSeguidas} falhas seguidas</span> : "sem falhas"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-1 text-base font-semibold">Custo de IA por dia</h2>
        <p className="mb-3 text-xs text-muted-foreground">Mês: {dolares(s.custo.mesUsd)}</p>
        {s.custo.porDia.length === 0 ? <p className="text-sm text-muted-foreground">Sem chamadas de IA nos últimos 30 dias.</p> : (
          <ul className="space-y-1" aria-label="Custo por dia">
            {s.custo.porDia.map((d) => (
              <li key={d.dia} className="flex items-center gap-2 text-xs">
                <span className="w-20 shrink-0 tabular-nums text-muted-foreground">{d.dia.slice(5).split("-").reverse().join("/")}</span>
                <span className="h-3 rounded-sm bg-chart-1" style={{ width: `${Math.max(2, (Number(d.usd) / maior) * 100)}%` }} aria-hidden />
                <span className="tabular-nums">{dolares(d.usd)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-1 text-base font-semibold">Relevância do topo</h2>
        <p className="mb-3 text-xs text-muted-foreground">Dos 10 primeiros de cada dia, quantos você marcou “serve” e quantos “não serve”.</p>
        {s.relevanciaTopo.length === 0 ? <p className="text-sm text-muted-foreground">Ainda não há editais no ranking dos últimos 30 dias.</p> : (
          <ul className="space-y-1" aria-label="Relevância do topo por dia">
            {s.relevanciaTopo.map((d) => (
              <li key={d.dia} className="flex items-center gap-2 text-xs">
                <span className="w-20 shrink-0 tabular-nums text-muted-foreground">{d.dia.slice(5).split("-").reverse().join("/")}</span>
                <span className="flex h-3 w-40 overflow-hidden rounded-sm bg-muted" aria-hidden>
                  <span className="bg-chart-1" style={{ width: `${d.serve * 10}%` }} />
                  <span className="bg-chart-2" style={{ width: `${d.nao_serve * 10}%` }} />
                </span>
                <span className="tabular-nums">{d.serve} serve · {d.nao_serve} não serve</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Alertas do sistema</h2>
        {s.alertasSistema.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum alerta do sistema.</p> : (
          <ul className="divide-y text-sm">
            {s.alertasSistema.map((a) => (
              <li key={a.id} className="flex gap-2 py-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                <span>{a.payload?.mensagem ?? "Aviso do sistema."} <span className="text-muted-foreground">· {dataHora(a.criadoEm)} · {a.situacao}</span></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
