import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router";
import { Toaster } from "sonner";
import { Layout } from "./componentes/Layout";
import Configuracoes from "./paginas/configuracoes/Configuracoes";
import Entrar from "./paginas/Entrar";
import { EmBreve, Mais } from "./paginas/Simples";
import { useTema } from "./lib/use-tema";

export const novoClient = () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

export default function App() {
  const [client] = useState(novoClient);
  const [tema] = useTema();
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Routes>
          <Route path="/entrar" element={<Entrar />} />
          <Route element={<Layout />}>
            <Route index element={<EmBreve titulo="Editais" frase="A lista de editais chega na próxima etapa (T19). Por enquanto, preencha as configurações." />} />
            <Route path="marcados" element={<EmBreve titulo="Marcados" frase={"Os editais que você marcar como \"serve\" aparecem aqui."} />} />
            <Route path="saude" element={<EmBreve titulo="Saúde" frase="Coletas, diários e custo de IA aparecem aqui na etapa T19." />} />
            <Route path="mais" element={<Mais />} />
            <Route path="configuracoes/:aba?" element={<Configuracoes />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster theme={tema === "escuro" ? "dark" : "light"} position="bottom-center" />
    </QueryClientProvider>
  );
}
