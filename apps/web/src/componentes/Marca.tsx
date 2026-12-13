import { cn } from "@/lib/utils";

export function Marca({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <img src="/marca.svg" alt="" className="size-10 shrink-0 dark:brightness-125" />
      <span className="whitespace-nowrap text-base font-semibold tracking-tight">
        abby <span className="font-medium text-muted-foreground">licit</span>
      </span>
    </span>
  );
}
