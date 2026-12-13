import { BarraSalvar } from "@/componentes/BarraSalvar";
import { Carregando, ErroCard } from "@/componentes/estados";
import { NotaSelo } from "@/componentes/NotaSelo";
import { Card } from "@/componentes/ui/outros";
import { useConfiguracao, useSalvar } from "@/lib/dados";
import { CRITERIOS, EDITAL_EXEMPLO, notaExemplo } from "@/lib/nota-exemplo";
import { pegar, useRascunho } from "@/lib/rascunho";
import type { Configuracao } from "@/lib/tipos";
import { Deslizante } from "./Campo";

export default function Ranking() {
  const q = useConfiguracao();
  const salvar = useSalvar<Configuracao>("/configuracao", "configuracao");
  const r = useRascunho(q.data);
  if (q.isPending) return <Carregando />;
  if (!r.valor) return <ErroCard onRepetir={() => q.refetch()} />;
  const c = r.valor;
  const soma = Object.values(c.pesos).reduce((a, b) => a + b, 0);
  const nota = notaExemplo(c.pesos);

  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {CRITERIOS.map((k) => (
            <Deslizante key={k.chave} rotulo={k.nome} valor={c.pesos[k.chave] ?? 0} onChange={(v) => r.mudar({ pesos: { ...c.pesos, [k.chave]: v } })} />
          ))}
          <p className="text-sm">Soma dos pesos: <strong className="tabular-nums" data-testid="soma">{soma}</strong></p>
          {soma === 0 && <p role="alert" className="text-sm text-warning">Com todos os pesos em zero, a nota fica sempre em zero.</p>}
        </div>
        <Card className="h-fit space-y-3">
          <p className="text-xs font-medium text-muted-foreground">Edital fictício, só para ver o efeito dos pesos</p>
          <div className="flex items-center gap-3">
            <NotaSelo nota={nota} corteResumo={c.corteFicha} corteImediato={c.limiteAlertaImediato} className="size-14 text-lg" />
            <div>
              <p className="font-medium">{EDITAL_EXEMPLO.objeto}</p>
              <p className="text-xs text-muted-foreground">{EDITAL_EXEMPLO.local}</p>
            </div>
          </div>
          <ul className="space-y-2">
            {CRITERIOS.map((k) => (
              <li key={k.chave} className="text-xs">
                <span className="flex justify-between"><span>{k.nome}</span><span className="tabular-nums">{Math.round((EDITAL_EXEMPLO.notas[k.chave] ?? 0) * 100)}%</span></span>
                <span className="mt-1 block h-1.5 rounded bg-muted"><span className="block h-full rounded bg-primary" style={{ width: `${(EDITAL_EXEMPLO.notas[k.chave] ?? 0) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <BarraSalvar sujo={r.sujo} salvando={salvar.isPending} onDescartar={r.descartar} onSalvar={() => salvar.mutate(pegar(c, ["pesos"]))} />
    </div>
  );
}
