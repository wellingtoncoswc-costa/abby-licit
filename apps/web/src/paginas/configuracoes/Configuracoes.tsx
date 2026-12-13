import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ComponentType } from "react";
import { Link, NavLink, useParams } from "react-router";
import { cn } from "@/lib/utils";
import { Titulo } from "../Simples";
import Alertas from "./Alertas";
import Aparencia from "./Aparencia";
import Cnaes from "./Cnaes";
import Custo from "./Custo";
import Diarios from "./Diarios";
import Empresa from "./Empresa";
import Orgaos from "./Orgaos";
import Ranking from "./Ranking";
import Regiao from "./Regiao";

const ABAS: { chave: string; nome: string; Tela: ComponentType }[] = [
  { chave: "empresa", nome: "Empresa", Tela: Empresa },
  { chave: "cnaes", nome: "CNAEs", Tela: Cnaes },
  { chave: "regiao", nome: "Região", Tela: Regiao },
  { chave: "orgaos", nome: "Órgãos e modalidades", Tela: Orgaos },
  { chave: "diarios", nome: "Diários", Tela: Diarios },
  { chave: "ranking", nome: "Ranking", Tela: Ranking },
  { chave: "alertas", nome: "Alertas", Tela: Alertas },
  { chave: "custo", nome: "Custo", Tela: Custo },
  { chave: "aparencia", nome: "Aparência", Tela: Aparencia },
];

/** Desktop: abas na lateral. Celular: lista de seções e cada uma abre sua página. */
export default function Configuracoes() {
  const { aba } = useParams();
  const atual = ABAS.find((a) => a.chave === aba);
  const Tela = (atual ?? ABAS[0]!).Tela;
  return (
    <>
      <Titulo>Configurações</Titulo>
      <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Seções" className={cn("lg:block", atual && "hidden")}>
          <ul className="divide-y rounded-xl border bg-card lg:divide-y-0 lg:border-0 lg:bg-transparent">
            {ABAS.map((a) => (
              <li key={a.chave}>
                <NavLink
                  to={`/configuracoes/${a.chave}`}
                  className={({ isActive }) =>
                    cn("flex min-h-11 items-center justify-between rounded-md px-4 text-sm lg:px-3 lg:hover:bg-muted", isActive && "lg:bg-muted lg:font-medium")
                  }
                >
                  {a.nome}
                  <ChevronRight className="size-4 text-muted-foreground lg:hidden" />
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <section aria-label={atual?.nome} className={cn("min-w-0", !atual && "hidden lg:block")}>
          {atual && (
            <Link to="/configuracoes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground lg:hidden">
              <ChevronLeft className="size-4" /> Configurações
            </Link>
          )}
          <h2 className="mb-4 text-lg font-semibold">{(atual ?? ABAS[0]!).nome}</h2>
          <Tela />
        </section>
      </div>
    </>
  );
}
