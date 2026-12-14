import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router";
import { Toaster } from "sonner";
import { Layout } from "./componentes/Layout";
import Configuracoes from "./paginas/configuracoes/Configuracoes";
import Edital from "./paginas/Edital";
import Editais from "./paginas/Editais";
import Saude from "./paginas/Saude";
import Entrar from "./paginas/Entrar";
import { Mais } from "./paginas/Simples";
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
            <Route index element={<Editais aba="ativos" />} />
            <Route path="marcados" element={<Editais aba="marcados" />} />
            <Route path="descartados" element={<Editais aba="descartados" />} />
            <Route path="editais/:id" element={<Edital />} />
            <Route path="saude" element={<Saude />} />
            <Route path="mais" element={<Mais />} />
            <Route path="configuracoes/:aba?" element={<Configuracoes />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster theme={tema === "escuro" ? "dark" : "light"} position="bottom-center" />
    </QueryClientProvider>
  );
}
