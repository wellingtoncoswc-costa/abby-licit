import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Carregando, ErroCard, Vazio } from "@/componentes/estados";
import { Etiquetas } from "@/componentes/Etiquetas";
import { Button } from "@/componentes/ui/button";
import { Input, Select } from "@/componentes/ui/input";
import { Badge, Card } from "@/componentes/ui/outros";
import { api } from "@/lib/api";
import { avisarErro } from "@/lib/dados";
import type { Cnae, Termo } from "@/lib/tipos";
import { Campo, Marcar } from "./Campo";

interface Sugestao {
  id: number;
  termo: string;
  tipo: "incluir" | "excluir";
  evidencias: number;
}

const TIPOS: Record<Cnae["tipo"], string> = {
  servico_presencial: "Serviço presencial",
  servico_remoto: "Serviço remoto",
  equipamento: "Equipamento",
};

function CartaoCnae({ cnae }: { cnae: Cnae }) {
  const qc = useQueryClient();
  const chaveTermos = ["termos", cnae.id];
  const termos = useQuery({ queryKey: chaveTermos, queryFn: () => api<Termo[]>(`/cnaes/${cnae.id}/termos`) });
  const refazer = () => qc.invalidateQueries({ queryKey: chaveTermos });
  const adicionar = useMutation({
    mutationFn: (v: { termo: string; tipo: "incluir" | "excluir" }) => api(`/cnaes/${cnae.id}/termos`, { method: "POST", corpo: v }),
    onSuccess: refazer,
    onError: avisarErro,
  });
  const remover = useMutation({
    mutationFn: (id: number) => api(`/cnaes/${cnae.id}/termos/${id}`, { method: "DELETE" }),
    onSuccess: refazer,
    onError: avisarErro,
  });
  const mudarTipo = useMutation({
    mutationFn: (tipo: string) => api(`/cnaes/${cnae.id}`, { method: "PUT", corpo: { tipo } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cnaes"] }),
    onError: avisarErro,
  });
  const apagar = useMutation({
    mutationFn: () => api(`/cnaes/${cnae.id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cnaes"] }),
    onError: avisarErro,
  });

  const sugestoes = useQuery({ queryKey: ["sugestoes", cnae.id], queryFn: () => api<Sugestao[]>(`/cnaes/${cnae.id}/sugestoes`) });
  const decidir = useMutation({
    mutationFn: ({ id, aceitar }: { id: number; aceitar: boolean }) => api(`/sugestoes/${id}/${aceitar ? "aceitar" : "recusar"}`, { method: "POST" }),
    onSuccess: (_r, { aceitar }) => {
      void qc.invalidateQueries({ queryKey: ["sugestoes", cnae.id] });
      if (aceitar) void refazer();
      toast.success(aceitar ? "Termo aceito: o filtro já usa." : "Sugestão recusada.");
    },
    onError: avisarErro,
  });

  const lista = termos.data ?? [];
  const de = (tipo: "incluir" | "excluir") => lista.filter((t) => t.tipo === tipo).map((t) => ({ id: t.id, texto: t.termo }));

  return (
    <Card className="space-y-4">
      {(sugestoes.data?.length ?? 0) > 0 && (
        <section aria-label={`Sugestões para o CNAE ${cnae.codigo}`} className="rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Sugestões pelo seu feedback</p>
          <ul className="space-y-2">
            {sugestoes.data!.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {s.tipo === "excluir" ? "Excluir" : "Incluir"} <strong className="font-medium">{s.termo}</strong>
                  <span className="text-muted-foreground"> · em {s.evidencias} editais</span>
                </span>
                <span className="flex gap-1">
                  <Button size="sm" onClick={() => decidir.mutate({ id: s.id, aceitar: true })} disabled={decidir.isPending}>Aceitar</Button>
                  <Button size="sm" variant="outline" onClick={() => decidir.mutate({ id: s.id, aceitar: false })} disabled={decidir.isPending}>Recusar</Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-sm">{cnae.codigo}{cnae.principal && <Badge className="ml-2">principal</Badge>}</p>
          <p className="text-sm text-muted-foreground">{cnae.descricao}</p>
        </div>
        <div className="flex items-center gap-2">
          <Select aria-label={`Tipo do CNAE ${cnae.codigo}`} className="w-48" value={cnae.tipo} onChange={(e) => mudarTipo.mutate(e.target.value)}>
            {Object.entries(TIPOS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </Select>
          <Button variant="ghost" size="icon" aria-label={`Remover CNAE ${cnae.codigo}`} onClick={() => confirm(`Remover o CNAE ${cnae.codigo} e seus termos?`) && apagar.mutate()}>
            <Trash2 />
          </Button>
        </div>
      </div>
      {termos.isPending ? <Carregando linhas={1} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Etiquetas rotulo="Termos de incluir" estilo="bg-secondary" itens={de("incluir")} onAdicionar={(termo) => adicionar.mutate({ termo, tipo: "incluir" })} onRemover={(id) => remover.mutate(id)} />
          <Etiquetas rotulo="Termos de excluir" estilo="border-critical/40" itens={de("excluir")} onAdicionar={(termo) => adicionar.mutate({ termo, tipo: "excluir" })} onRemover={(id) => remover.mutate(id)} />
        </div>
      )}
    </Card>
  );
}

function NovoCnae({ aoCriar }: { aoCriar: () => void }) {
  const [v, setV] = useState({ codigo: "", descricao: "", tipo: "servico_presencial", exigeCompra: false });
  const criar = useMutation({
    mutationFn: () => api("/cnaes", { method: "POST", corpo: v }),
    onSuccess: () => {
      toast.success("CNAE adicionado.");
      setV({ ...v, codigo: "", descricao: "" });
      aoCriar();
    },
    onError: avisarErro,
  });
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    criar.mutate();
  };
  return (
    <Card>
      <form onSubmit={enviar} className="grid gap-3 md:grid-cols-[10rem_1fr_12rem]">
        <Campo rotulo="Código" id="n-codigo"><Input id="n-codigo" className="font-mono" required placeholder="9511-8/00" value={v.codigo} onChange={(e) => setV({ ...v, codigo: e.target.value })} /></Campo>
        <Campo rotulo="Descrição" id="n-desc"><Input id="n-desc" required value={v.descricao} onChange={(e) => setV({ ...v, descricao: e.target.value })} /></Campo>
        <Campo rotulo="Tipo" id="n-tipo">
          <Select id="n-tipo" value={v.tipo} onChange={(e) => setV({ ...v, tipo: e.target.value })}>
            {Object.entries(TIPOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </Select>
        </Campo>
        <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-3">
          <Marcar rotulo="Equipamento: só casa quando o edital é de compra" marcado={v.exigeCompra} onChange={(x) => setV({ ...v, exigeCompra: x })} />
          <Button type="submit" disabled={criar.isPending}>Adicionar CNAE</Button>
        </div>
      </form>
    </Card>
  );
}

export default function Cnaes() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["cnaes"], queryFn: () => api<Cnae[]>("/cnaes") });
  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroCard onRepetir={() => q.refetch()} />;
  return (
    <div className="space-y-3">
      {q.data.length === 0 && <Vazio frase="Nenhum CNAE cadastrado. Adicione o primeiro abaixo." />}
      {q.data.map((c) => <CartaoCnae key={c.id} cnae={c} />)}
      <NovoCnae aoCriar={() => qc.invalidateQueries({ queryKey: ["cnaes"] })} />
    </div>
  );
}
