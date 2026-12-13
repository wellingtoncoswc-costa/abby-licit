import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Ellipsis, Landmark, LogOut, Moon, Settings, Star, Sun } from "lucide-react";
import { NavLink, Navigate, Outlet, useLocation } from "react-router";
import { api, ErroApi } from "@/lib/api";
import type { Usuario } from "@/lib/tipos";
import { useTema } from "@/lib/use-tema";
import { cn } from "@/lib/utils";
import { Carregando, FaixaSemConexao } from "./estados";
import { Marca } from "./Marca";

const destinos = [
  { para: "/", rotulo: "Editais", icone: Landmark, fim: true },
  { para: "/marcados", rotulo: "Marcados", icone: Star },
  { para: "/saude", rotulo: "Saúde", icone: Activity, soDesktop: true },
  { para: "/configuracoes", rotulo: "Configurações", icone: Settings },
];

export function useEu() {
  return useQuery({
    queryKey: ["eu"],
    queryFn: () => api<{ usuario: Usuario }>("/auth/eu"),
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export function useSair() {
  const qc = useQueryClient();
  return async () => {
    await api("/auth/logout", { method: "POST" });
    qc.clear();
    window.location.assign("/entrar");
  };
}

export function BotaoTema({ className }: { className?: string }) {
  const [tema, alternar] = useTema();
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={tema === "claro" ? "Usar tema escuro" : "Usar tema claro"}
      className={cn("flex h-10 items-center gap-3 rounded-md px-3 hover:bg-sidebar-accent", className)}
    >
      {tema === "claro" ? <Moon className="size-5 shrink-0" /> : <Sun className="size-5 shrink-0" />}
      <span className="hidden whitespace-nowrap text-sm group-hover/rail:inline">{tema === "claro" ? "Tema escuro" : "Tema claro"}</span>
    </button>
  );
}

const classeItem = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex h-10 items-center gap-3 rounded-md px-3 text-sm hover:bg-sidebar-accent",
    isActive && "bg-sidebar-accent font-medium text-sidebar-primary",
  );

/** Área logada: trilho lateral no desktop (a partir de lg) e barra inferior no celular. */
export function Layout() {
  const eu = useEu();
  const sair = useSair();
  const local = useLocation();
  if (eu.isPending) return <div className="p-6"><Carregando /></div>;
  if (eu.error instanceof ErroApi && eu.error.status === 401) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;

  return (
    <div className="flex min-h-full flex-col">
      <FaixaSemConexao />
      <div className="flex flex-1">
        <nav aria-label="Principal" className="group/rail sticky top-0 hidden h-screen w-16 shrink-0 flex-col overflow-hidden border-r bg-sidebar px-3 py-4 transition-[width] hover:w-60 motion-reduce:transition-none lg:flex">
          <Marca className="mb-4 px-0" />
          <ul className="flex flex-1 flex-col gap-1">
            {destinos.filter((d) => d.rotulo !== "Configurações").map((d) => (
              <li key={d.para}>
                <NavLink to={d.para} end={d.fim} className={classeItem} aria-label={d.rotulo}>
                  <d.icone className="size-5 shrink-0" />
                  <span className="hidden whitespace-nowrap group-hover/rail:inline">{d.rotulo}</span>
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-1">
            <NavLink to="/configuracoes" className={classeItem} aria-label="Configurações">
              <Settings className="size-5 shrink-0" />
              <span className="hidden whitespace-nowrap group-hover/rail:inline">Configurações</span>
            </NavLink>
            <BotaoTema />
            <button type="button" onClick={sair} className="flex h-10 items-center gap-3 rounded-md px-3 hover:bg-sidebar-accent" aria-label="Sair">
              <LogOut className="size-5 shrink-0" />
              <span className="hidden whitespace-nowrap text-sm group-hover/rail:inline">Sair</span>
            </button>
          </div>
        </nav>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-4 md:px-6 lg:px-8 lg:pb-8 lg:pt-8">
          <div className="mb-4 flex lg:hidden"><Marca /></div>
          <Outlet />
        </main>
      </div>

      <nav aria-label="Principal (celular)" className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-sidebar pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[...destinos.filter((d) => !d.soDesktop), { para: "/mais", rotulo: "Mais", icone: Ellipsis }].map((d) => (
          <NavLink
            key={d.para}
            to={d.para}
            end={"fim" in d && d.fim}
            className={({ isActive }) =>
              cn("flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs", isActive ? "font-medium text-sidebar-primary" : "text-muted-foreground")
            }
          >
            <d.icone className="size-5" />
            {d.rotulo}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
