import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { BuscaMunicipio } from "@/componentes/BuscaMunicipio";
import { Carregando, ErroCard, Vazio } from "@/componentes/estados";
import { Button } from "@/componentes/ui/button";
import { Input } from "@/componentes/ui/input";
import { Card } from "@/componentes/ui/outros";
import { api } from "@/lib/api";
import { avisarErro } from "@/lib/dados";
import type { FonteDiario, MunicipioBusca } from "@/lib/tipos";
import { Campo, Marcar } from "./Campo";

export default function Diarios() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["diarios"], queryFn: () => api<FonteDiario[]>("/diarios") });
  const refazer = () => qc.invalidateQueries({ queryKey: ["diarios"] });
  const [url, setUrl] = useState("");
  const [cidade, setCidade] = useState<MunicipioBusca | null>(null);
  const [formato, setFormato] = useState("");
  const [codigoOrgao, setCodigoOrgao] = useState("");

  const criar = useMutation({
    mutationFn: () => api("/diarios", { method: "POST", corpo: { url, municipioIbge: cidade?.codigoIbge ?? null, formato: formato.trim() || null, codigoOrgao: codigoOrgao.trim() || null } }),
    onSuccess: () => {
      toast.success("Diário adicionado.");
      setUrl("");
      setCidade(null);
      setFormato("");
      setCodigoOrgao("");
      refazer();
    },
    onError: avisarErro,
  });
  const ativar = useMutation({
    mutationFn: (d: FonteDiario) => api(`/diarios/${d.id}`, { method: "PUT", corpo: { ativo: !d.ativo } }),
    onSuccess: refazer,
    onError: avisarErro,
  });
  const apagar = useMutation({
    mutationFn: (id: number) => api(`/diarios/${id}`, { method: "DELETE" }),
    onSuccess: refazer,
    onError: avisarErro,
  });
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    criar.mutate();
  };

  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroCard onRepetir={() => q.refetch()} />;
  return (
    <div className="space-y-3">
      {q.data.length === 0 && <Vazio frase="Nenhum diário oficial cadastrado." />}
      {q.data.map((d) => (
        <Card key={d.id} className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm">{d.url}</p>
            <p className="text-xs text-muted-foreground">
              {d.municipioIbge ? `IBGE ${d.municipioIbge}` : "Sem município"}
              {d.formato ? ` · ${d.formato}${d.codigoOrgao ? ` (órgão ${d.codigoOrgao})` : ""}` : ""} · {d.falhasSeguidas} falhas seguidas
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Marcar rotulo="Ativo" marcado={d.ativo} onChange={() => ativar.mutate(d)} />
            <Button variant="ghost" size="icon" aria-label={`Remover diário ${d.url}`} onClick={() => confirm("Remover este diário?") && apagar.mutate(d.id)}><Trash2 /></Button>
          </div>
        </Card>
      ))}
      <Card>
        <form onSubmit={enviar} className="grid gap-3 md:grid-cols-2">
          <Campo rotulo="Endereço do diário oficial" id="d-url"><Input id="d-url" type="url" required placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></Campo>
          <Campo rotulo={cidade ? `Município: ${cidade.nome}/${cidade.uf}` : "Município"}><BuscaMunicipio onEscolher={setCidade} /></Campo>
          <Campo rotulo="Formato (opcional)" id="d-formato"><Input id="d-formato" placeholder="imap-transparencia" value={formato} onChange={(e) => setFormato(e.target.value)} /></Campo>
          <Campo rotulo="Código do órgão na API (opcional)" id="d-codigo"><Input id="d-codigo" inputMode="numeric" placeholder="1686" value={codigoOrgao} onChange={(e) => setCodigoOrgao(e.target.value)} /></Campo>
          <div className="md:col-span-2"><Button type="submit" disabled={criar.isPending}>Adicionar diário</Button></div>
        </form>
      </Card>
    </div>
  );
}
