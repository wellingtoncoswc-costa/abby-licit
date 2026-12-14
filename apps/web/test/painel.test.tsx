import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { MotivoRanking } from "../src/componentes/edital";
import Edital from "../src/paginas/Edital";
import Editais from "../src/paginas/Editais";
import { falsificarApi } from "./util";

const config = { corteFicha: 60, limiteAlertaImediato: 80, pesos: { encaixe: 30, me_epp: 20, distancia: 15, valor: 15, prazo: 10, documentos: 10 } };
const criterios = {
  documentos: { nota: 0.5, motivo: "pasta de documentos chega na fase 2" },
  encaixe: { nota: 1, motivo: "encaixe alto no CNAE 9511-8/00" },
  distancia: { nota: 1, motivo: "serviço remoto: a distância não conta", ignorado: true },
  prazo: { nota: 0.2, motivo: "2 dia(s) útil(eis) até o encerramento: prazo curto, atenção", alerta: true },
};

function renderizarEm(ui: React.ReactElement, rota: string, caminho = "*") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path={caminho} element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("MotivoRanking", () => {
  it("mostra a linha de motivo e, aberto, os critérios em ordem fixa com peso e nota", async () => {
    render(<MotivoRanking motivo="Manutenção de computadores." criterios={criterios} pesos={config.pesos} />);
    expect(screen.getByText("Manutenção de computadores.")).toBeInTheDocument();
    expect(screen.queryByText(/peso 30/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /ver critérios/i }));
    const linhas = document.querySelectorAll("[data-criterio]");
    expect([...linhas].map((l) => l.getAttribute("data-criterio"))).toEqual(["encaixe", "distancia", "prazo", "documentos"]);
    expect(screen.getByText("peso 30 · 100%")).toBeInTheDocument();
    expect(screen.getByText("fora da soma")).toBeInTheDocument();
    expect(screen.getByText(/prazo curto, atenção/)).toHaveClass("text-warning");
  });
});

const item = (id: number, extra = {}) => ({
  id,
  nota: 88,
  chegouEm: "2026-12-14T10:00:00Z",
  objeto: `Manutenção de computadores lote ${id}`,
  orgao: "Prefeitura de Itabela",
  cidade: "Itabela",
  uf: "BA",
  valor: "45000.00",
  sigiloso: false,
  dispensa: false,
  fonte: "pncp",
  tipo: "servico",
  dataEncerramento: "2027-02-10T13:00:00Z",
  link: null,
  motivo: "Encaixe alto em manutenção.",
  feedback: null,
  eliminado: false,
  distanciaKm: 0,
  ...extra,
});
const lista = (itens: unknown[]) => ({ itens, total: itens.length, acimaDoCorte: itens.length, pagina: 1, tamanho: 20, config });

describe("tela Editais", () => {
  it("lista com nota, motivo e valor, e descartar chama a API com o feedback", async () => {
    const chamadas = falsificarApi({ "GET /editais": lista([item(1), item(2, { dispensa: true, sigiloso: true })]), "POST /editais/1/feedback": null });
    renderizarEm(<Editais aba="ativos" />, "/");
    const cartao1 = (await screen.findByText("Manutenção de computadores lote 1")).closest("li")!;
    expect(within(cartao1).getByText("Encaixe alto em manutenção.")).toBeInTheDocument();
    expect(within(cartao1).getByText("R$ 45.000,00")).toBeInTheDocument();
    expect(within(cartao1).getByText("88")).toBeInTheDocument();
    const cartao2 = screen.getByText("Manutenção de computadores lote 2").closest("li")!;
    expect(within(cartao2).getByText("dispensa")).toBeInTheDocument();
    expect(within(cartao2).getByText("valor sigiloso")).toBeInTheDocument();

    await userEvent.click(within(cartao1).getByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.caminho === "/editais/1/feedback")).toBe(true));
    expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ valor: "descartado" });
  });

  it("a busca vai para a API e a aba de descartados oferece 'Trazer de volta'", async () => {
    const chamadas = falsificarApi({
      "GET /editais": lista([item(3, { motivo: "prazo encerrado", eliminado: false, feedback: "descartado" })]),
      "DELETE /editais/3/feedback": null,
    });
    renderizarEm(<Editais aba="descartados" />, "/descartados");
    await userEvent.click(await screen.findByRole("button", { name: /trazer de volta/i }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "DELETE" && c.caminho === "/editais/3/feedback")).toBe(true));
    expect(chamadas.find((c) => c.metodo === "GET")?.caminho).toContain("aba=descartados");
  });

  it("sem editais mostra a frase de vazio", async () => {
    falsificarApi({ "GET /editais": lista([]) });
    renderizarEm(<Editais aba="marcados" />, "/marcados");
    expect(await screen.findByText(/nenhum edital marcado/i)).toBeInTheDocument();
  });
});

const detalhe = {
  edital: { id: 9, fonte: "pncp", numeroProcesso: "123/2026", modalidade: 6, dispensa: false, objeto: "Manutenção de computadores", informacaoComplementar: null, valorEstimado: "45000.00", sigiloso: false, dataAbertura: null, dataEncerramento: "2027-02-10T13:00:00Z", linkPortal: "https://pncp.gov.br/x", orgao: "Prefeitura de Itabela", cidade: "Itabela", uf: "BA" },
  ranking: { nota: 88, criterios, eliminado: false, motivoEliminacao: null, chegouEm: "2026-12-14T10:00:00Z" },
  classificacao: { cnaes: [{ codigo: "9511-8/00", encaixe: "alto" }], tipo: "servico", loteMisto: false, motivo: "Manutenção de computadores." },
  cnaesPorTermo: [],
  itens: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, numero: i + 1, descricao: `Item ${i + 1}`, quantidade: "2", unidade: "un", valorUnitarioEstimado: "100.00" })),
  ficha: {
    modelo: "m",
    geradaEm: "2026-12-14T10:00:00Z",
    dados: {
      objeto: { valor: "Manutenção de computadores", arquivo: 1, pagina: 3 },
      itens_interesse: [],
      datas: { abertura: null, encerramento: { valor: "10/02/2027 10h", arquivo: 1, pagina: 5 }, sessao: null, impugnacao: null, esclarecimentos: null },
      portal: null,
      criterio_julgamento: null,
      regime: null,
      exigencias: { atestados: [], visita_tecnica: { valor: "Visita no prédio", obrigatoria: true, arquivo: 1, pagina: 7 }, amostra: null },
      riscos: [],
      leitura_parcial: true,
      arquivos: [{ titulo: "Edital.pdf", paginas: 30, ocr: false }],
    },
  },
  arquivos: [{ id: 55, titulo: "Edital.pdf", tipo: "Edital", tamanho: 100, paginas: 30, guardado: true }],
  feedback: { atual: null, historico: [] },
  config,
};

describe("tela Edital", () => {
  it("a ficha mostra a página de cada campo, 'não encontrado' e o aviso de leitura parcial", async () => {
    falsificarApi({ "GET /editais/9": detalhe });
    renderizarEm(<Edital />, "/editais/9", "/editais/:id");
    expect(await screen.findByText(/leitura parcial/i)).toBeInTheDocument();
    expect(screen.getByText("Visita técnica (obrigatória)")).toBeInTheDocument();
    expect(screen.getAllByText("não encontrado no edital").length).toBeGreaterThan(3);
    expect(screen.getAllByRole("button", { name: /abrir o edital na página/i })).toHaveLength(3);
  });

  it("clicar na página abre o PDF do arquivo certo naquela página", async () => {
    falsificarApi({ "GET /editais/9": detalhe });
    renderizarEm(<Edital />, "/editais/9", "/editais/:id");
    await userEvent.click(await screen.findByRole("button", { name: "Abrir o edital na página 3" }));
    expect(screen.getByTitle("Edital.pdf")).toHaveAttribute("src", "/api/arquivos/55#page=3");
    await userEvent.click(screen.getByRole("button", { name: "Fechar PDF" }));
    expect(screen.queryByTitle("Edital.pdf")).not.toBeInTheDocument();
  });

  it("os critérios aparecem abertos e os itens são cortados em 10", async () => {
    falsificarApi({ "GET /editais/9": detalhe });
    renderizarEm(<Edital />, "/editais/9", "/editais/:id");
    expect(await screen.findByText("peso 30 · 100%")).toBeInTheDocument();
    expect(screen.queryByText("Item 11")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /ver todos os 12/i }));
    expect(screen.getByText("Item 12")).toBeInTheDocument();
  });
});

describe("sugestões de termos na aba CNAEs", () => {
  const cnae = { id: 7, codigo: "9511-8/00", descricao: "Reparação de computadores", tipo: "servico_presencial", principal: false, exigeCompra: false };
  const sugestoes = [
    { id: 5, termo: "ambulancia", tipo: "excluir", evidencias: 4 },
    { id: 6, termo: "help desk", tipo: "incluir", evidencias: 3 },
  ];

  it("mostra as sugestões do CNAE e aceitar e recusar chamam a API", async () => {
    const chamadas = falsificarApi({ "GET /cnaes": [cnae], "GET /cnaes/7/termos": [], "GET /cnaes/7/sugestoes": sugestoes, "POST /sugestoes/5/aceitar": null, "POST /sugestoes/6/recusar": null });
    const { default: Cnaes } = await import("../src/paginas/configuracoes/Cnaes");
    renderizarEm(<Cnaes />, "/");
    const bloco = await screen.findByRole("region", { name: /sugestões para o cnae 9511/i });
    expect(within(bloco).getByText("ambulancia")).toBeInTheDocument();
    expect(within(bloco).getByText(/em 4 editais/)).toBeInTheDocument();
    expect(within(bloco).getByText("help desk")).toBeInTheDocument();

    const itens = within(bloco).getAllByRole("listitem");
    await userEvent.click(within(itens[0]!).getByRole("button", { name: "Aceitar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.caminho === "/sugestoes/5/aceitar")).toBe(true));
    await userEvent.click(within(itens[1]!).getByRole("button", { name: "Recusar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.caminho === "/sugestoes/6/recusar")).toBe(true));
  });

  it("sem sugestões o bloco não aparece", async () => {
    falsificarApi({ "GET /cnaes": [cnae], "GET /cnaes/7/termos": [], "GET /cnaes/7/sugestoes": [] });
    const { default: Cnaes } = await import("../src/paginas/configuracoes/Cnaes");
    renderizarEm(<Cnaes />, "/");
    await screen.findByText("9511-8/00");
    expect(screen.queryByRole("region", { name: /sugestões/i })).not.toBeInTheDocument();
  });
});

describe("tela Saúde", () => {
  it("mostra a relevância do topo por dia", async () => {
    falsificarApi({
      "GET /painel/saude": {
        coletas: [],
        diarios: [],
        custo: { hojeUsd: "0", mesUsd: "0", tetoDiaUsd: "5.00", porDia: [] },
        alertasSistema: [],
        alertasEnviadosHoje: 0,
        relevanciaTopo: [{ dia: "2026-12-14", serve: 6, nao_serve: 2 }],
      },
    });
    const { default: Saude } = await import("../src/paginas/Saude");
    renderizarEm(<Saude />, "/saude");
    expect(await screen.findByText("6 serve · 2 não serve")).toBeInTheDocument();
    expect(screen.getByText("14/12")).toBeInTheDocument();
  });
});
