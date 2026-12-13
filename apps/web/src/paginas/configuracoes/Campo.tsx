import type { ReactNode } from "react";
import { Rotulo } from "@/componentes/ui/outros";

export const Campo = ({ rotulo, id, children }: { rotulo: string; id?: string; children: ReactNode }) => (
  <div>
    <Rotulo htmlFor={id}>{rotulo}</Rotulo>
    {children}
  </div>
);

export const Marcar = ({ rotulo, marcado, onChange }: { rotulo: string; marcado: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex min-h-10 items-center gap-2 text-sm">
    <input type="checkbox" className="size-4 accent-primary" checked={marcado} onChange={(e) => onChange(e.target.checked)} />
    {rotulo}
  </label>
);

/** Lista de opções marcáveis que edita um vetor de valores. */
export function Opcoes<T extends string | number>({ rotulo, opcoes, valor, onChange }: {
  rotulo: string;
  opcoes: { valor: T; nome: string }[];
  valor: T[];
  onChange: (v: T[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium text-muted-foreground">{rotulo}</legend>
      {opcoes.map((o) => (
        <Marcar
          key={o.valor}
          rotulo={o.nome}
          marcado={valor.includes(o.valor)}
          onChange={(m) => onChange(m ? [...valor, o.valor] : valor.filter((v) => v !== o.valor))}
        />
      ))}
    </fieldset>
  );
}

export const Deslizante = ({ rotulo, valor, min = 0, max = 100, unidade = "", onChange }: {
  rotulo: string;
  valor: number;
  min?: number;
  max?: number;
  unidade?: string;
  onChange: (v: number) => void;
}) => (
  <label className="block">
    <span className="mb-1 flex justify-between text-sm">
      {rotulo}
      <span className="font-medium tabular-nums">{valor}{unidade}</span>
    </span>
    <input type="range" className="h-6 w-full accent-primary" min={min} max={max} value={valor} aria-label={rotulo} onChange={(e) => onChange(Number(e.target.value))} />
  </label>
);

/** Texto de dinheiro do formulário para o que a API aceita: vazio vira null, vírgula vira ponto. */
export const dinheiroOuNulo = (v: string | null) => (v == null || v.trim() === "" ? null : v.trim().replace(",", "."));
