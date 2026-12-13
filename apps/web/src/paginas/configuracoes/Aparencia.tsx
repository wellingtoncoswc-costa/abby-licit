import { Moon, Sun } from "lucide-react";
import { Button } from "@/componentes/ui/button";
import { useTema } from "@/lib/use-tema";

export default function Aparencia() {
  const [tema, alternar] = useTema();
  return (
    <div className="space-y-3">
      <p className="text-sm">Tema atual: <strong>{tema === "claro" ? "claro" : "escuro"}</strong></p>
      <Button variant="outline" onClick={alternar}>
        {tema === "claro" ? <Moon /> : <Sun />} Usar tema {tema === "claro" ? "escuro" : "claro"}
      </Button>
    </div>
  );
}
