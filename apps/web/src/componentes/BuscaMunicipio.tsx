import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { MunicipioBusca } from "@/lib/tipos";
import { Input } from "./ui/input";

/** Campo de busca de município por nome (sem acento); `onEscolher` recebe o município clicado. */
export function BuscaMunicipio({ onEscolher, placeholder = "Buscar município" }: {
  onEscolher: (m: MunicipioBusca) => void;
  placeholder?: string;
}) {
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTermo(texto.trim()), 250);
    return () => clearTimeout(t);
  }, [texto]);
  const { data = [] } = useQuery({
    queryKey: ["municipios", termo],
    queryFn: () => api<MunicipioBusca[]>(`/municipios?busca=${encodeURIComponent(termo)}`),
    enabled: termo.length >= 2,
  });
  return (
    <div className="relative">
      <Input value={texto} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setTexto(e.target.value)} />
      {data.length > 0 && termo === texto.trim() && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover p-1 shadow-md">
          {data.map((m) => (
            <li key={m.codigoIbge}>
              <button
                type="button"
                className="w-full rounded px-2 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  onEscolher(m);
                  setTexto("");
                  setTermo("");
                }}
              >
                {m.nome}/{m.uf}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
