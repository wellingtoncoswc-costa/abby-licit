import { useEffect, useState } from "react";

/** Cópia editável de um dado do servidor; `sujo` indica mudança não salva e volta a zero quando o servidor responde. */
export function useRascunho<T extends object>(servidor: T | undefined) {
  const [valor, setValor] = useState<T | undefined>(servidor);
  useEffect(() => setValor(servidor), [servidor]);
  const sujo = !!valor && !!servidor && JSON.stringify(valor) !== JSON.stringify(servidor);
  return {
    valor,
    sujo,
    mudar: (p: Partial<T>) => setValor((v) => (v ? { ...v, ...p } : v)),
    descartar: () => setValor(servidor),
  };
}

export const pegar = <T extends object, K extends keyof T>(o: T, chaves: K[]) =>
  Object.fromEntries(chaves.map((k) => [k, o[k]])) as Pick<T, K>;
