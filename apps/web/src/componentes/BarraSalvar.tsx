import { Button } from "./ui/button";

/** Barra fixa no rodapé da aba; só aparece quando há mudança. */
export function BarraSalvar({ sujo, salvando, onSalvar, onDescartar }: {
  sujo: boolean;
  salvando?: boolean;
  onSalvar: () => void;
  onDescartar: () => void;
}) {
  if (!sujo) return null;
  return (
    <div className="sticky bottom-16 z-10 -mx-4 mt-6 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur lg:bottom-0">
      <Button variant="ghost" onClick={onDescartar}>Descartar</Button>
      <Button onClick={onSalvar} disabled={salvando}>Salvar</Button>
    </div>
  );
}
