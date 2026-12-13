import { LogOut, Moon, Sun } from "lucide-react";
import { Link } from "react-router";
import { Vazio } from "@/componentes/estados";
import { useSair } from "@/componentes/Layout";
import { Card } from "@/componentes/ui/outros";
import { useTema } from "@/lib/use-tema";

export const Titulo = ({ children }: { children: string }) => (
  <h1 className="mb-4 text-2xl font-semibold tracking-tight">{children}</h1>
);

/** Telas que chegam em tarefas seguintes (T19). */
export const EmBreve = ({ titulo, frase }: { titulo: string; frase: string }) => (
  <>
    <Titulo>{titulo}</Titulo>
    <Vazio frase={frase} acao={<Link to="/configuracoes" className="inline-flex h-10 items-center rounded-md border bg-card px-4 text-sm font-medium hover:bg-muted">Abrir configurações</Link>} />
  </>
);

/** "Mais" do celular: o que não cabe na barra inferior. */
export function Mais() {
  const sair = useSair();
  const [tema, alternar] = useTema();
  return (
    <>
      <Titulo>Mais</Titulo>
      <Card className="divide-y p-0">
        <Link to="/saude" className="block px-4 py-4">Saúde do sistema</Link>
        <button type="button" onClick={alternar} className="flex w-full items-center gap-2 px-4 py-4 text-left">
          {tema === "claro" ? <Moon className="size-4" /> : <Sun className="size-4" />}
          {tema === "claro" ? "Usar tema escuro" : "Usar tema claro"}
        </button>
        <button type="button" onClick={sair} className="flex w-full items-center gap-2 px-4 py-4 text-left">
          <LogOut className="size-4" /> Sair
        </button>
      </Card>
    </>
  );
}
