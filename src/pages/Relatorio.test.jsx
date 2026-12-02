// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { CarteiraProvider } from "../lib/CarteiraContext";
import Relatorio from "./Relatorio";

const ATIVOS = [
  { codigo: "ITUB3", classe: "Ações", nota: 1, precoTeto: 25, cotacao: 30, quantidade: 20 },
  { codigo: "MXRF11", classe: "FIIs", nota: 1, precoTeto: 12, cotacao: 10, quantidade: 20 },
];

function renderRelatorio() {
  return render(
    <CarteiraProvider>
      <Relatorio />
    </CarteiraProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("carteira:ativos", JSON.stringify(ATIVOS));
});

describe("Relatório da Carteira", () => {
  it("mostra resumo, ativos acima do teto e o anexo com todos os ativos", () => {
    renderRelatorio();

    expect(screen.getByRole("heading", { name: "Relatório da Carteira" })).toBeTruthy();
    expect(screen.getByText(/1 ativo está acima do preço-teto/)).toBeTruthy();
    within(screen.getByRole("table", { name: "Ativos acima do preço-teto" })).getByText("ITUB3");

    const anexo = screen.getByRole("region", { name: /Posição completa/ });
    expect(within(anexo).getByText("ITUB3")).toBeTruthy();
    expect(within(anexo).getByText("MXRF11")).toBeTruthy();
    expect(screen.getByRole("region", { name: /Metodologia/ })).toBeTruthy();
  });

  it("imprime pelo diálogo do navegador e baixa o CSV da posição", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const criarUrl = vi.fn(() => "blob:teste");
    URL.createObjectURL = criarUrl;
    URL.revokeObjectURL = vi.fn();
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderRelatorio();
    fireEvent.click(screen.getByRole("button", { name: "Imprimir / Salvar PDF" }));
    fireEvent.click(screen.getByRole("button", { name: "CSV da posição" }));

    expect(print).toHaveBeenCalledOnce();
    expect(criarUrl).toHaveBeenCalledOnce();
    expect(clique).toHaveBeenCalledOnce();
    // Sem operações registradas não há o que exportar
    expect(screen.getByRole("button", { name: "CSV do histórico" }).disabled).toBe(true);
  });
});
