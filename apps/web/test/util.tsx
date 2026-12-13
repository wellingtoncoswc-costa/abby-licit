import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";

type Resposta = unknown | ((corpo: unknown) => unknown);
export type Chamada = { metodo: string; caminho: string; corpo: unknown };

/** `fetch` falso: mapa "METODO /caminho" -> resposta JSON (ou função do corpo). Guarda as chamadas feitas. */
export function falsificarApi(rotas: Record<string, Resposta>) {
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? "GET";
      const caminho = url.replace(/^\/api/, "");
      const corpo = init?.body ? JSON.parse(String(init.body)) : undefined;
      chamadas.push({ metodo, caminho, corpo });
      const achada = rotas[`${metodo} ${caminho}`] ?? rotas[`${metodo} ${caminho.split("?")[0]}`];
      if (achada === undefined) return new Response(JSON.stringify({ erro: { codigo: "x", mensagem: `sem rota ${metodo} ${caminho}` } }), { status: 404 });
      const r = typeof achada === "function" ? achada(corpo) : achada;
      return r === null ? new Response(null, { status: 204 }) : new Response(JSON.stringify(r), { status: 200 });
    }),
  );
  return chamadas;
}

export function renderizar(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}
