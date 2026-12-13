import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { BarraSalvar } from "@/componentes/BarraSalvar";
import { BuscaMunicipio } from "@/componentes/BuscaMunicipio";
import { Carregando, ErroCard } from "@/componentes/estados";
import { api } from "@/lib/api";
import { useEmpresa, useSalvar } from "@/lib/dados";
import { pegar, useRascunho } from "@/lib/rascunho";
import type { Empresa } from "@/lib/tipos";
import { Campo, Deslizante } from "./Campo";

type Resumo = { base: { codigoIbge: number; nome: string; uf: string } | null; raioKm: number; quantidade: number };

export default function Regiao() {
  const q = useEmpresa();
  const salvar = useSalvar<Empresa>("/empresa", "empresa");
  const r = useRascunho(q.data);
  const base = r.valor?.municipioBaseIbge ?? null;
  const raio = r.valor?.raioKm ?? 0;

  // O raio muda a cada arrasto; espera o dedo parar antes de perguntar à API.
  const [raioAtraso, setRaioAtraso] = useState(raio);
  useEffect(() => {
    const t = setTimeout(() => setRaioAtraso(raio), 250);
    return () => clearTimeout(t);
  }, [raio]);
  const resumo = useQuery({
    queryKey: ["regiao", base, raioAtraso],
    queryFn: () => api<Resumo>(`/regiao?${base ? `municipio=${base}&` : ""}raio=${raioAtraso}`),
    enabled: !!r.valor && raioAtraso === raio,
  });

  if (q.isPending) return <Carregando />;
  if (!r.valor) return <ErroCard onRepetir={() => q.refetch()} />;

  return (
    <div className="space-y-6">
      <Campo rotulo="Município base">
        <p className="mb-2 flex items-center gap-2 text-sm">
          <MapPin className="size-4 text-muted-foreground" />
          {resumo.data?.base ? `${resumo.data.base.nome}/${resumo.data.base.uf}` : "Nenhum município escolhido"}
        </p>
        <BuscaMunicipio onEscolher={(m) => r.mudar({ municipioBaseIbge: m.codigoIbge })} />
      </Campo>
      <Deslizante rotulo="Raio de atuação" valor={raio} min={0} max={600} unidade=" km" onChange={(v) => r.mudar({ raioKm: v })} />
      <p className="text-sm tabular-nums" aria-live="polite">
        {resumo.data ? `${resumo.data.quantidade} municípios no raio` : "Calculando…"}
      </p>
      <BarraSalvar sujo={r.sujo} salvando={salvar.isPending} onDescartar={r.descartar} onSalvar={() => salvar.mutate(pegar(r.valor!, ["municipioBaseIbge", "raioKm"]))} />
    </div>
  );
}
