import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "./api";
import { avisarErro } from "./dados";

export type ValorFeedback = "serve" | "nao_serve" | "descartado";

export interface Criterio {
  nota: number;
  motivo: string;
  alerta?: boolean;
  ignorado?: boolean;
}

export interface ConfigRanking {
  corteFicha: number;
  limiteAlertaImediato: number;
  pesos: Record<string, number>;
}

export interface ItemLista {
  id: number;
  nota: number;
  chegouEm: string;
  objeto: string;
  orgao: string | null;
  cidade: string | null;
  uf: string | null;
  valor: string | null;
  sigiloso: boolean;
  dispensa: boolean;
  fonte: "pncp" | "diario";
  tipo: string | null;
  dataEncerramento: string | null;
  link: string | null;
  motivo: string | null;
  feedback: ValorFeedback | null;
  eliminado: boolean;
  distanciaKm: number | null;
}

export interface ListaEditais {
  itens: ItemLista[];
  total: number;
  acimaDoCorte: number;
  pagina: number;
  tamanho: number;
  config: ConfigRanking;
}

export interface Citacao {
  valor: string;
  arquivo: number;
  pagina: number;
}

/** Dados da ficha resumida (`ficha.dados`), como o job `ficha` os grava. */
export interface DadosFicha {
  objeto: Citacao | null;
  itens_interesse: Citacao[];
  datas: Record<"abertura" | "encerramento" | "sessao" | "impugnacao" | "esclarecimentos", Citacao | null>;
  portal: Citacao | null;
  criterio_julgamento: Citacao | null;
  regime: Citacao | null;
  exigencias: { atestados: Citacao[]; visita_tecnica: (Citacao & { obrigatoria: boolean }) | null; amostra: Citacao | null };
  riscos: Citacao[];
  leitura_parcial: boolean;
  arquivos: { titulo: string; paginas: number; ocr: boolean }[];
}

export interface DetalheEdital {
  edital: {
    id: number;
    fonte: "pncp" | "diario";
    numeroProcesso: string | null;
    modalidade: number | null;
    dispensa: boolean;
    objeto: string;
    informacaoComplementar: string | null;
    valorEstimado: string | null;
    sigiloso: boolean;
    dataAbertura: string | null;
    dataEncerramento: string | null;
    linkPortal: string | null;
    orgao: string | null;
    cidade: string | null;
    uf: string | null;
  };
  ranking: { nota: number; criterios: Record<string, Criterio>; eliminado: boolean; motivoEliminacao: string | null; chegouEm: string };
  classificacao: { cnaes: { codigo: string; encaixe: string }[]; tipo: string | null; loteMisto: boolean; motivo: string | null } | null;
  cnaesPorTermo: string[];
  itens: { id: number; numero: number; descricao: string; quantidade: string | null; unidade: string | null; valorUnitarioEstimado: string | null }[];
  ficha: { dados: DadosFicha; modelo: string | null; geradaEm: string } | null;
  arquivos: { id: number; titulo: string | null; tipo: string | null; tamanho: number | null; paginas: number | null; guardado: boolean }[];
  feedback: { atual: ValorFeedback | null; historico: { valor: ValorFeedback; criadoEm: string }[] };
  config: ConfigRanking;
}

export interface Saude {
  coletas: { id: number; fonte: string; tipo_job: string; paginas: number; novos: number; atualizados: number; duracao_ms: number | null; sucesso: boolean; criado_em: string }[];
  diarios: { id: number; url: string; formato: string | null; ativo: boolean; cidade: string | null; ultimaEdicaoEm: string | null; ultimaLeituraEm: string | null; falhasSeguidas: number }[];
  custo: { hojeUsd: string; mesUsd: string; tetoDiaUsd: string; porDia: { dia: string; usd: string }[] };
  alertasSistema: { id: number; situacao: string; payload: { mensagem?: string } | null; criadoEm: string }[];
  alertasEnviadosHoje: number;
  relevanciaTopo: { dia: string; serve: number; nao_serve: number }[];
}

export interface Filtros {
  aba: "ativos" | "marcados" | "descartados";
  ordem?: string;
  tipo?: string;
  modalidade?: string;
  uf?: string;
  regiao?: string;
  raio?: string;
  dispensa?: boolean;
  busca?: string;
  pagina?: number;
}

const consulta = (f: Filtros) => {
  const q = new URLSearchParams({ aba: f.aba, pagina: String(f.pagina ?? 1) });
  for (const k of ["ordem", "tipo", "modalidade", "busca", "uf", "regiao", "raio"] as const) if (f[k]) q.set(k, f[k]!);
  if (f.dispensa) q.set("dispensa", "true");
  return q.toString();
};

export const useEditais = (f: Filtros) =>
  useQuery({ queryKey: ["editais", f], queryFn: () => api<ListaEditais>(`/editais?${consulta(f)}`), placeholderData: keepPreviousData });

export const useEdital = (id: number) => useQuery({ queryKey: ["edital", id], queryFn: () => api<DetalheEdital>(`/editais/${id}`) });

export const useSaude = () => useQuery({ queryKey: ["saude"], queryFn: () => api<Saude>("/painel/saude") });

/** Marca o edital e avisa com "Desfazer" (que remove o último feedback). */
export function useFeedback() {
  const qc = useQueryClient();
  const atualizar = () => {
    void qc.invalidateQueries({ queryKey: ["editais"] });
    void qc.invalidateQueries({ queryKey: ["edital"] });
  };
  return useMutation({
    mutationFn: ({ id, valor }: { id: number; valor: ValorFeedback }) => api(`/editais/${id}/feedback`, { method: "POST", corpo: { valor } }),
    onSuccess: (_r, { id, valor }) => {
      atualizar();
      const frase = valor === "serve" ? "Marcado como serve." : valor === "nao_serve" ? "Marcado como não serve." : "Edital descartado.";
      toast(frase, { duration: 4000, action: { label: "Desfazer", onClick: () => void api(`/editais/${id}/feedback`, { method: "DELETE" }).then(atualizar).catch(avisarErro) } });
    },
    onError: avisarErro,
  });
}

/** "Trazer de volta" um descartado: remove o último feedback. */
export function useDesfazerFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api(`/editais/${id}/feedback`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["editais"] });
      void qc.invalidateQueries({ queryKey: ["edital"] });
      toast.success("Edital de volta à lista.");
    },
    onError: avisarErro,
  });
}
