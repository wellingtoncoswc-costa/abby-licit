import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ErroApi } from "./api";
import type { Configuracao, Empresa } from "./tipos";

export const avisarErro = (e: unknown) => toast.error(e instanceof ErroApi ? e.message : "Algo deu errado.");

export function useEmpresa() {
  return useQuery({ queryKey: ["empresa"], queryFn: () => api<Empresa>("/empresa") });
}

export function useConfiguracao() {
  return useQuery({ queryKey: ["configuracao"], queryFn: () => api<Configuracao>("/configuracao") });
}

/** PUT na rota e atualiza o cache com o que o servidor devolveu. */
export function useSalvar<T>(caminho: "/empresa" | "/configuracao", chave: "empresa" | "configuracao") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (corpo: Partial<T>) => api<T>(caminho, { method: "PUT", corpo }),
    onSuccess: (novo) => {
      qc.setQueryData([chave], novo);
      toast.success("Salvo.");
    },
    onError: avisarErro,
  });
}
