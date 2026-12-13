import { BarraSalvar } from "@/componentes/BarraSalvar";
import { Carregando, ErroCard } from "@/componentes/estados";
import { Input } from "@/componentes/ui/input";
import { useConfiguracao, useSalvar } from "@/lib/dados";
import { pegar, useRascunho } from "@/lib/rascunho";
import type { Configuracao } from "@/lib/tipos";
import { Campo, Opcoes } from "./Campo";

const ESFERAS = [
  { valor: "F", nome: "Federal" },
  { valor: "E", nome: "Estadual" },
  { valor: "M", nome: "Municipal" },
  { valor: "D", nome: "Distrital" },
];
const TIPOS = [
  { valor: "prefeitura", nome: "Prefeituras" },
  { valor: "camara", nome: "Câmaras municipais" },
  { valor: "autarquia", nome: "Autarquias" },
  { valor: "estado", nome: "Órgãos estaduais" },
  { valor: "federal", nome: "Órgãos federais" },
  { valor: "outro", nome: "Outros" },
];
const MODALIDADES = [
  { valor: 4, nome: "Concorrência eletrônica" },
  { valor: 6, nome: "Pregão eletrônico" },
  { valor: 8, nome: "Dispensa" },
  { valor: 12, nome: "Credenciamento" },
];

export default function Orgaos() {
  const q = useConfiguracao();
  const salvar = useSalvar<Configuracao>("/configuracao", "configuracao");
  const r = useRascunho(q.data);
  if (q.isPending) return <Carregando />;
  if (!r.valor) return <ErroCard onRepetir={() => q.refetch()} />;
  const c = r.valor;
  return (
    <div>
      <div className="grid gap-6 md:grid-cols-3">
        <Opcoes rotulo="Esferas" opcoes={ESFERAS} valor={c.esferas} onChange={(v) => r.mudar({ esferas: v })} />
        <Opcoes rotulo="Tipos de órgão" opcoes={TIPOS} valor={c.tiposOrgao} onChange={(v) => r.mudar({ tiposOrgao: v })} />
        <Opcoes rotulo="Modalidades" opcoes={MODALIDADES} valor={c.modalidades} onChange={(v) => r.mudar({ modalidades: v })} />
      </div>
      <div className="mt-6 max-w-xs">
        <Campo rotulo="Consultar dispensas abertas a cada (minutos)" id="intervalo">
          <Input id="intervalo" type="number" min={1} value={c.intervaloDispensasMin} onChange={(e) => r.mudar({ intervaloDispensasMin: Math.max(1, Number(e.target.value)) })} />
        </Campo>
      </div>
      <BarraSalvar sujo={r.sujo} salvando={salvar.isPending} onDescartar={r.descartar} onSalvar={() => salvar.mutate(pegar(c, ["esferas", "tiposOrgao", "modalidades", "intervaloDispensasMin"]))} />
    </div>
  );
}
