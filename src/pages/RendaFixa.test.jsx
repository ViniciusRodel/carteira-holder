// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { CarteiraProvider } from "../lib/CarteiraContext";
import RendaFixa from "./RendaFixa";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const ATIVOS = [
  {
    codigo: "CDB BANCO A 110% CDI", classe: "Renda Fixa", nota: 1, precoTeto: 0, cotacao: 300000, quantidade: 1,
    indexador: "CDI", taxa: 100, dataAplicacao: "2026-11-27", valorAplicado: 1000,
  },
  { codigo: "LCA BANCO A", classe: "Renda Fixa", nota: 1, precoTeto: 0, cotacao: 1000, quantidade: 1 },
  { codigo: "TESOURO SELIC 2029", classe: "Renda Fixa", nota: 1, precoTeto: 0, cotacao: 5000, quantidade: 1, vencimento: "2029-03-01" },
];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("carteira:ativos", JSON.stringify(ATIVOS));
});

const renderTela = () =>
  render(
    <CarteiraProvider>
      <RendaFixa />
    </CarteiraProvider>
  );

describe("Renda Fixa", () => {
  it("não busca nada ao abrir e mostra o emissor acima do limite do FGC", () => {
    renderTela();
    const fgc = within(screen.getByRole("table", { name: "Exposição ao FGC por emissor" }));
    expect(fgc.getByText("BANCO A")).toBeTruthy();
    expect(screen.getByText(/1 emissor\(es\) acima do limite/)).toBeTruthy();
    within(screen.getByRole("table", { name: "Vencimentos da renda fixa" })).getByText("2029");
  });

  it("atualiza o saldo pela curva do CDI ao clicar", async () => {
    server.use(
      http.get("https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados", () =>
        HttpResponse.json([
          { data: "27/11/2026", valor: "0.05" },
          { data: "30/11/2026", valor: "0.05" },
        ])
      )
    );
    renderTela();

    fireEvent.click(screen.getByRole("button", { name: "Atualizar pela curva" }));

    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/1 títulos atualizados com o CDI até 30\/11\/2026/));
    const salvo = JSON.parse(localStorage.getItem("carteira:ativos"))[0];
    expect(salvo.cotacao).toBe(1001); // 1000 × 1,0005² = 1001,00025 → centavos
    expect(salvo.precoMedio).toBe(1000);
  });

  it("mostra o erro do Banco Central sem mexer nos saldos", async () => {
    server.use(http.get("https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados", () => new HttpResponse(null, { status: 503 })));
    renderTela();

    fireEvent.click(screen.getByRole("button", { name: "Atualizar pela curva" }));

    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/Não atualizou: Banco Central HTTP 503/));
    expect(JSON.parse(localStorage.getItem("carteira:ativos"))[0].cotacao).toBe(300000);
  });
});
