import { WifiOff } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "./ui/button";
import { Card, Skeleton } from "./ui/outros";

export const Carregando = ({ linhas = 3 }: { linhas?: number }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Carregando">
    {Array.from({ length: linhas }, (_, i) => (
      <Skeleton key={i} className="h-16 w-full" />
    ))}
  </div>
);

export const Vazio = ({ frase, acao }: { frase: string; acao?: ReactNode }) => (
  <div className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
    <img src="/marca.svg" alt="" className="size-12 opacity-40" />
    <p>{frase}</p>
    {acao}
  </div>
);

export const ErroCard = ({ onRepetir }: { onRepetir?: () => void }) => (
  <Card className="flex flex-col items-start gap-3 border-critical/30">
    <p>Não foi possível carregar. Confira a conexão e tente de novo.</p>
    {onRepetir && <Button variant="outline" onClick={onRepetir}>Tentar de novo</Button>}
  </Card>
);

/** Faixa fina no topo quando o navegador está sem rede. */
export function FaixaSemConexao() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-warning px-3 py-1 text-xs font-medium text-foreground">
      <WifiOff className="size-3.5" /> Sem conexão: os dados podem estar desatualizados.
    </div>
  );
}
