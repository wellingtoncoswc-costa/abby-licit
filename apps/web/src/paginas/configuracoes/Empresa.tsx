import { Carregando, ErroCard } from "@/componentes/estados";
import { BarraSalvar } from "@/componentes/BarraSalvar";
import { Input, Select } from "@/componentes/ui/input";
import { useEmpresa, useSalvar } from "@/lib/dados";
import { pegar, useRascunho } from "@/lib/rascunho";
import type { Empresa as TEmpresa } from "@/lib/tipos";
import { Campo, dinheiroOuNulo, Marcar } from "./Campo";

export default function Empresa() {
  const q = useEmpresa();
  const salvar = useSalvar<TEmpresa>("/empresa", "empresa");
  const r = useRascunho(q.data);
  if (q.isPending) return <Carregando />;
  if (!r.valor) return <ErroCard onRepetir={() => q.refetch()} />;
  const e = r.valor;
  const nulo = (v: string) => (v.trim() === "" ? null : v.trim());

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <Campo rotulo="Razão social" id="razao"><Input id="razao" value={e.razaoSocial} onChange={(x) => r.mudar({ razaoSocial: x.target.value })} /></Campo>
        <Campo rotulo="Nome fantasia" id="fantasia"><Input id="fantasia" value={e.nomeFantasia ?? ""} onChange={(x) => r.mudar({ nomeFantasia: nulo(x.target.value) })} /></Campo>
        <Campo rotulo="CNPJ (vazio antes de abrir)" id="cnpj"><Input id="cnpj" className="font-mono" value={e.cnpj ?? ""} onChange={(x) => r.mudar({ cnpj: nulo(x.target.value) })} /></Campo>
        <Campo rotulo="Porte" id="porte">
          <Select id="porte" value={e.porte} onChange={(x) => r.mudar({ porte: x.target.value as TEmpresa["porte"] })}>
            <option value="MEI">MEI</option>
            <option value="ME">ME (microempresa)</option>
            <option value="EPP">EPP (pequeno porte)</option>
          </Select>
        </Campo>
        <Campo rotulo="Valor mínimo do edital (R$)" id="vmin"><Input id="vmin" inputMode="decimal" value={e.valorMin ?? ""} onChange={(x) => r.mudar({ valorMin: dinheiroOuNulo(x.target.value) })} /></Campo>
        <Campo rotulo="Valor máximo do edital (R$)" id="vmax"><Input id="vmax" inputMode="decimal" value={e.valorMax ?? ""} onChange={(x) => r.mudar({ valorMax: dinheiroOuNulo(x.target.value) })} /></Campo>
        <Campo rotulo="Contratos simultâneos que comporta" id="contratos">
          <Input id="contratos" type="number" min={0} value={e.contratosSimultaneos ?? ""} onChange={(x) => r.mudar({ contratosSimultaneos: x.target.value === "" ? null : Number(x.target.value) })} />
        </Campo>
        <div className="flex items-end"><Marcar rotulo="Atende fora da região (serviço presencial)" marcado={e.atendeFora} onChange={(v) => r.mudar({ atendeFora: v })} /></div>
      </div>
      <BarraSalvar
        sujo={r.sujo}
        salvando={salvar.isPending}
        onDescartar={r.descartar}
        onSalvar={() => salvar.mutate(pegar(e, ["razaoSocial", "nomeFantasia", "cnpj", "porte", "valorMin", "valorMax", "contratosSimultaneos", "atendeFora"]))}
      />
    </div>
  );
}
