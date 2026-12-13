import { X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./ui/input";

export interface Etiqueta {
  id: number;
  texto: string;
}

/** Etiquetas removíveis com campo para adicionar (Enter). */
export function Etiquetas({ rotulo, itens, onAdicionar, onRemover, estilo }: {
  rotulo: string;
  itens: Etiqueta[];
  onAdicionar: (texto: string) => void;
  onRemover: (id: number) => void;
  estilo: string;
}) {
  const [texto, setTexto] = useState("");
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted-foreground">{rotulo}</p>
      <ul className="mb-2 flex flex-wrap gap-1.5">
        {itens.map((i) => (
          <li key={i.id} className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs", estilo)}>
            {i.texto}
            <button type="button" aria-label={`Remover ${i.texto}`} onClick={() => onRemover(i.id)} className="rounded hover:bg-foreground/10">
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <Input
        value={texto}
        placeholder="Adicionar e apertar Enter"
        aria-label={`Adicionar em ${rotulo}`}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && texto.trim()) {
            e.preventDefault();
            onAdicionar(texto.trim());
            setTexto("");
          }
        }}
      />
    </div>
  );
}
