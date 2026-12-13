import { cn } from "@/lib/utils";

/** Nota do ranking: cheio acima do corte do alerta imediato, suave acima do corte do resumo, neutro abaixo. */
export function NotaSelo({ nota, corteResumo, corteImediato, className }: {
  nota: number;
  corteResumo: number;
  corteImediato: number;
  className?: string;
}) {
  const estilo =
    nota >= corteImediato
      ? "bg-primary text-primary-foreground"
      : nota >= corteResumo
        ? "bg-primary/10 text-primary"
        : "text-muted-foreground";
  return (
    <span
      className={cn("inline-flex size-10 items-center justify-center rounded-full text-sm font-semibold tabular-nums", estilo, className)}
      title={`Nota ${nota}`}
    >
      {nota}
    </span>
  );
}
