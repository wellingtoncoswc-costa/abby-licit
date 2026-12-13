import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { Button } from "@/componentes/ui/button";
import { Input } from "@/componentes/ui/input";
import { Rotulo } from "@/componentes/ui/outros";
import { useEu } from "@/componentes/Layout";
import { api, ErroApi } from "@/lib/api";

export default function Entrar() {
  const qc = useQueryClient();
  const ir = useNavigate();
  const eu = useEu();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const entrar = useMutation({
    mutationFn: () => api("/auth/login", { method: "POST", corpo: { email, senha } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["eu"] });
      ir("/", { replace: true });
    },
  });
  if (eu.data) return <Navigate to="/" replace />;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    entrar.mutate();
  };
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={enviar} className="w-full max-w-sm rounded-2xl border bg-card p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src="/marca.svg" alt="" className="size-16 dark:brightness-125" />
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">abby</h1>
          <p className="font-medium text-muted-foreground">licit</p>
        </div>
        <div className="space-y-4">
          <div>
            <Rotulo htmlFor="email">E-mail</Rotulo>
            <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Rotulo htmlFor="senha">Senha</Rotulo>
            <Input id="senha" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={entrar.isPending}>Entrar</Button>
          {entrar.error && (
            <p role="alert" className="text-sm text-critical">
              {entrar.error instanceof ErroApi ? entrar.error.message : "Não foi possível entrar."}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
