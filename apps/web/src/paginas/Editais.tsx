import { MapPin, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, useSearchParams } from "react-router";
import { Carregando, ErroCard, Vazio } from "@/componentes/estados";
import { BotoesFeedback, DispensaChip, FonteChip, PontoNovo, PrazoChip, TipoChip, Valor } from "@/componentes/edital";
import { NotaSelo } from "@/componentes/NotaSelo";
import { Button } from "@/componentes/ui/button";
import { Input } from "@/componentes/ui/input";
import { Card } from "@/componentes/ui/outros";
import { useDesfazerFeedback, useEditais, useFeedback, type Filtros, type ItemLista } from "@/lib/editais";
import { cn } from "@/lib/utils";
import { Titulo } from "./Simples";

const ABAS = [
  { aba: "ativos", para: "/", rotulo: "Ativos" },
  { aba: "marcados", para: "/marcados", rotulo: "Marcados" },
  { aba: "descartados", para: "/descartados", rotulo: "Descartados" },
] as const;
const MODALIDADES = [["", "Todas as modalidades"], ["6", "Pregão eletrônico"], ["4", "Concorrência eletrônica"], ["8", "Dispensa"], ["12", "Credenciamento"]];
const TIPOS = [["", "Serviço ou equipamento"], ["servico", "Serviço"], ["equipamento", "Equipamento"], ["misto", "Serviço e equipamento"]];
const REGIOES = [["", "Qualquer região"], ["NE", "Nordeste"], ["SE", "Sudeste"], ["S", "Sul"], ["CO", "Centro-Oeste"], ["N", "Norte"]];
const RAIOS = [["", "Raio da empresa"], ["50", "até 50 km"], ["100", "até 100 km"], ["200", "até 200 km"], ["300", "até 300 km"], ["500", "até 500 km"], ["0", "Brasil todo"]];
const UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");
const VISITA = "abby-ultima-visita";
const selecao = "h-10 rounded-md border bg-card px-3 text-sm";

/** A data da visita anterior, lida uma vez; a atual é gravada ao sair da tela. */
function useUltimaVisita() {
  const [anterior] = useState(() => {
    try {
      return Number(localStorage.getItem(VISITA)) || 0;
    } catch {
      return 0;
    }
  });
  useEffect(
    () => () => {
      try {
        localStorage.setItem(VISITA, String(Date.now()));
      } catch {
        /* sem armazenamento: tudo aparece como novo */
      }
    },
    [],
  );
  return anterior;
}

function Cartao({ e, aba, config, anterior }: { e: ItemLista; aba: Filtros["aba"]; config: { corteFicha: number; limiteAlertaImediato: number; pesos: Record<string, number> }; anterior: number }) {
  const feedback = useFeedback();
  const trazer = useDesfazerFeedback();
  const novo = anterior > 0 && new Date(e.chegouEm).getTime() > anterior;
  return (
    <Card className="p-0">
      <Link to={`/editais/${e.id}`} className="block rounded-xl p-4 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="flex gap-3">
          <NotaSelo nota={Math.round(e.nota)} corteResumo={config.corteFicha} corteImediato={config.limiteAlertaImediato} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex gap-2">
              {novo && <PontoNovo />}
              <p className="line-clamp-2 text-[15px] font-medium">{e.objeto}</p>
            </div>
            <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{e.motivo ?? "Sem motivo registrado."}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <PrazoChip data={e.dataEncerramento} />
              <TipoChip tipo={e.tipo} />
              {e.dispensa && <DispensaChip />}
              <Valor valor={e.valor} sigiloso={e.sigiloso} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="min-w-0 truncate">{e.orgao ?? "órgão não informado"}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" />
                {[e.cidade, e.uf].filter(Boolean).join("/") || "local não informado"}
                {e.distanciaKm !== null && ` · ${e.distanciaKm} km`}
              </span>
              <FonteChip fonte={e.fonte} />
            </div>
          </div>
        </div>
      </Link>
      <div className="flex justify-end border-t px-2 py-1">
        {aba === "descartados" ? (
          <Button variant="ghost" size="sm" disabled={e.eliminado} onClick={() => trazer.mutate(e.id)}>Trazer de volta</Button>
        ) : (
          <BotoesFeedback atual={e.feedback} onMarcar={(valor) => feedback.mutate({ id: e.id, valor })} />
        )}
      </div>
    </Card>
  );
}

export default function Editais({ aba }: { aba: Filtros["aba"] }) {
  const [busca, setBusca] = useSearchParams();
  const f: Filtros = {
    aba,
    ordem: busca.get("ordem") ?? undefined,
    tipo: busca.get("tipo") ?? undefined,
    modalidade: busca.get("modalidade") ?? undefined,
    uf: busca.get("uf") ?? undefined,
    regiao: busca.get("regiao") ?? undefined,
    raio: busca.get("raio") ?? undefined,
    dispensa: busca.get("dispensa") === "1",
    busca: busca.get("q") ?? undefined,
    pagina: Number(busca.get("pagina")) || 1,
  };
  const q = useEditais(f);
  const anterior = useUltimaVisita();
  const mudar = (chave: string, valor: string | null) => {
    const novo = new URLSearchParams(busca);
    if (valor) novo.set(chave, valor);
    else novo.delete(chave);
    if (chave !== "pagina") novo.delete("pagina");
    setBusca(novo, { replace: true });
  };
  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", dateStyle: "long" }).format(new Date());
  const lista = q.data;
  const novos = lista ? lista.itens.filter((e) => anterior > 0 && new Date(e.chegouEm).getTime() > anterior).length : 0;
  return (
    <>
      <Titulo>Editais</Titulo>
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">
        {hoje}
        {lista && aba === "ativos" && ` · ${lista.acimaDoCorte} acima do corte${novos ? `, ${novos} novos` : ""}`}
      </p>
      <nav aria-label="Abas" className="mb-4 flex gap-1 border-b">
        {ABAS.map((a) => (
          <NavLink key={a.aba} to={a.para} end className={({ isActive }) => cn("-mb-px flex h-11 items-center border-b-2 px-4 text-sm", isActive ? "border-primary font-medium text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {a.rotulo}
          </NavLink>
        ))}
      </nav>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input aria-label="Buscar" placeholder="Buscar no objeto ou no órgão" className="pl-9" defaultValue={f.busca} onKeyDown={(ev) => ev.key === "Enter" && mudar("q", ev.currentTarget.value.trim() || null)} />
        </div>
        <select aria-label="Tipo" className={selecao} value={f.tipo ?? ""} onChange={(ev) => mudar("tipo", ev.target.value || null)}>
          {TIPOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <select aria-label="Modalidade" className={selecao} value={f.modalidade ?? ""} onChange={(ev) => mudar("modalidade", ev.target.value || null)}>
          {MODALIDADES.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <select aria-label="Estado" className={selecao} value={f.uf ?? ""} onChange={(ev) => mudar("uf", ev.target.value || null)}>
          <option value="">Qualquer estado</option>
          {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
        <select aria-label="Região" className={selecao} value={f.regiao ?? ""} onChange={(ev) => mudar("regiao", ev.target.value || null)}>
          {REGIOES.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <select aria-label="Raio" className={selecao} value={f.raio ?? ""} onChange={(ev) => mudar("raio", ev.target.value || null)}>
          {RAIOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <select aria-label="Ordem" className={selecao} value={f.ordem ?? "nota"} onChange={(ev) => mudar("ordem", ev.target.value === "nota" ? null : ev.target.value)}>
          <option value="nota">Maior nota</option>
          <option value="prazo">Prazo mais curto</option>
        </select>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" checked={f.dispensa} onChange={(ev) => mudar("dispensa", ev.target.checked ? "1" : null)} />
          só dispensas
        </label>
      </div>
      {q.isPending ? (
        <Carregando linhas={4} />
      ) : q.isError || !lista ? (
        <ErroCard onRepetir={() => q.refetch()} />
      ) : lista.itens.length === 0 ? (
        <Vazio frase={aba === "ativos" ? "Nenhum edital ativo com esses filtros." : aba === "marcados" ? "Nenhum edital marcado como \"serve\" ainda." : "Nenhum edital descartado."} />
      ) : (
        <>
          <ul className="space-y-3">
            {lista.itens.map((e) => (
              <li key={e.id}>
                <Cartao e={e} aba={aba} config={lista.config} anterior={anterior} />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <Button variant="outline" disabled={f.pagina === 1} onClick={() => mudar("pagina", String((f.pagina ?? 1) - 1))}>Anterior</Button>
            <span>{lista.total} editais · página {lista.pagina}</span>
            <Button variant="outline" disabled={lista.pagina * lista.tamanho >= lista.total} onClick={() => mudar("pagina", String((f.pagina ?? 1) + 1))}>Próxima</Button>
          </div>
        </>
      )}
    </>
  );
}
