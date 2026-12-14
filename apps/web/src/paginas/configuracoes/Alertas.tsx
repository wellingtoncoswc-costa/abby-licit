import { BarraSalvar } from "@/componentes/BarraSalvar";
import { Carregando, ErroCard } from "@/componentes/estados";
import { NotaSelo } from "@/componentes/NotaSelo";
import { Input } from "@/componentes/ui/input";
import { useConfiguracao, useSalvar } from "@/lib/dados";
import { pegar, useRascunho } from "@/lib/rascunho";
import type { Configuracao } from "@/lib/tipos";
import { Campo, Deslizante } from "./Campo";

export default function Alertas() {
  const q = useConfiguracao();
  const salvar = useSalvar<Configuracao>("/configuracao", "configuracao");
  const r = useRascunho(q.data);
  if (q.isPending) return <Carregando />;
  if (!r.valor) return <ErroCard onRepetir={() => q.refetch()} />;
  const c = r.valor;
  return (
    <div>
      <div className="grid gap-6 md:grid-cols-2">
        <Campo rotulo="Horário do resumo diário (America/Bahia)" id="hora"><Input id="hora" type="time" value={c.horaResumo} onChange={(e) => r.mudar({ horaResumo: e.target.value })} /></Campo>
        <Campo rotulo="Chat do Telegram (id numérico)" id="telegram"><Input id="telegram" inputMode="numeric" placeholder="Mande /start ao bot para ver o seu" value={c.telegramChatId ?? ""} onChange={(e) => r.mudar({ telegramChatId: e.target.value.trim() || null })} /></Campo>
        <Deslizante rotulo="Nota mínima para entrar no resumo e na ficha" valor={c.corteFicha} onChange={(v) => r.mudar({ corteFicha: v })} />
        <Deslizante rotulo="Nota mínima para alerta imediato" valor={c.limiteAlertaImediato} onChange={(v) => r.mudar({ limiteAlertaImediato: v })} />
      </div>
      <div className="mt-6 flex items-center gap-3 text-sm text-muted-foreground">
        Como aparece na lista:
        {[c.limiteAlertaImediato, Math.max(c.corteFicha, 0), Math.max(c.corteFicha - 1, 0)].map((n, i) => (
          <NotaSelo key={i} nota={n} corteResumo={c.corteFicha} corteImediato={c.limiteAlertaImediato} />
        ))}
      </div>
      <BarraSalvar sujo={r.sujo} salvando={salvar.isPending} onDescartar={r.descartar} onSalvar={() => salvar.mutate(pegar(c, ["horaResumo", "telegramChatId", "corteFicha", "limiteAlertaImediato"]))} />
    </div>
  );
}
