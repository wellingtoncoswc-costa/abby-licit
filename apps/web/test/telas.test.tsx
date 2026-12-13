import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import Aparencia from "../src/paginas/configuracoes/Aparencia";
import Cnaes from "../src/paginas/configuracoes/Cnaes";
import Ranking from "../src/paginas/configuracoes/Ranking";
import { notaExemplo } from "../src/lib/nota-exemplo";
import { falsificarApi, renderizar } from "./util";

const config = {
  empresaId: 1,
  pesos: { encaixe: 30, me_epp: 20, distancia: 15, valor: 15, prazo: 10, documentos: 10 },
  corteFicha: 60,
  limiteAlertaImediato: 80,
};

describe("tema", () => {
  it("alternar persiste em abby-tema e aplica a classe dark", async () => {
    renderizar(<Aparencia />);
    await userEvent.click(screen.getByRole("button", { name: /tema escuro/i }));
    expect(localStorage.getItem("abby-tema")).toBe("escuro");
    expect(document.documentElement).toHaveClass("dark");
    await userEvent.click(screen.getByRole("button", { name: /tema claro/i }));
    expect(localStorage.getItem("abby-tema")).toBe("claro");
    expect(document.documentElement).not.toHaveClass("dark");
  });
});

describe("aba CNAEs", () => {
  const cnae = { id: 7, codigo: "9511-8/00", descricao: "Reparação de computadores", tipo: "servico_presencial", principal: false, exigeCompra: false };

  it("mostra termos como etiquetas e adiciona com Enter", async () => {
    const termos = [
      { id: 1, termo: "manutencao de computadores", tipo: "incluir" },
      { id: 2, termo: "ar condicionado", tipo: "excluir" },
    ];
    const chamadas = falsificarApi({
      "GET /cnaes": [cnae],
      "GET /cnaes/7/termos": termos,
      "POST /cnaes/7/termos": { id: 3 },
    });
    renderizar(<Cnaes />);
    expect(await screen.findByText("manutencao de computadores")).toBeInTheDocument();
    expect(screen.getByText("ar condicionado")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Adicionar em Termos de excluir"), "Veículos{Enter}");
    await waitFor(() =>
      expect(chamadas.find((c) => c.metodo === "POST" && c.caminho === "/cnaes/7/termos")?.corpo).toEqual({ termo: "Veículos", tipo: "excluir" }),
    );
  });

  it("remove um termo pelo botão da etiqueta", async () => {
    const chamadas = falsificarApi({
      "GET /cnaes": [cnae],
      "GET /cnaes/7/termos": [{ id: 1, termo: "rede logica", tipo: "incluir" }],
      "DELETE /cnaes/7/termos/1": null,
    });
    renderizar(<Cnaes />);
    await userEvent.click(await screen.findByRole("button", { name: "Remover rede logica" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "DELETE" && c.caminho === "/cnaes/7/termos/1")).toBe(true));
  });
});

describe("aba Ranking", () => {
  it("a nota de exemplo acompanha os pesos e a soma fica visível", () => {
    expect(notaExemplo(config.pesos)).toBe(91);
    expect(notaExemplo({ encaixe: 0, me_epp: 0, distancia: 0, valor: 0, prazo: 0, documentos: 0 })).toBe(0);
    // só o critério de documentos (nota 50%) pesa
    expect(notaExemplo({ encaixe: 0, me_epp: 0, distancia: 0, valor: 0, prazo: 0, documentos: 10 })).toBe(50);
  });

  it("mexer num peso atualiza a soma, mostra Salvar e envia só os pesos", async () => {
    const chamadas = falsificarApi({ "GET /configuracao": config, "PUT /configuracao": (c: unknown) => ({ ...config, ...(c as object) }) });
    renderizar(<Ranking />);
    expect(await screen.findByTestId("soma")).toHaveTextContent("100");
    expect(screen.queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();

    const encaixe = screen.getByRole("slider", { name: "Encaixe nos CNAEs" });
    fireEvent.change(encaixe, { target: { value: "28" } });
    expect(screen.getByTestId("soma")).toHaveTextContent("98");

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => {
      const put = chamadas.find((c) => c.metodo === "PUT");
      expect(put?.corpo).toEqual({ pesos: { ...config.pesos, encaixe: 28 } });
    });
  });
});
