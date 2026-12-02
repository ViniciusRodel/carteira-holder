// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { criarSupabaseFalso } from "./test/supabaseFalso";
import { desligarNuvem, storage } from "./lib/storage";

// O App usa o cliente global; aqui ele vira o falso (definido em cada teste).
let clienteAtual = null;
vi.mock("./lib/supabaseCliente", () => ({
  get clienteSupabase() {
    return clienteAtual;
  },
  DOMINIO_LOGIN: "exemplo.com",
}));

const { default: App } = await import("./App");

const SESSAO = { user: { id: "u1", email: "fulano@exemplo.com" } };
const ATIVOS_NUVEM = [{ codigo: "ITUB3", classe: "Ações", nota: 10, precoTeto: 0, cotacao: 100, quantidade: 3 }];

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
});
afterEach(() => {
  desligarNuvem();
  clienteAtual = null;
});

describe("App", () => {
  it("sem Supabase configurado abre direto, sem login (modo local)", async () => {
    clienteAtual = null;
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sair" })).toBeNull();
    expect(screen.getByText("Dados salvos neste dispositivo")).toBeTruthy();
  });

  it("com Supabase e sem sessão, mostra o login", async () => {
    clienteAtual = criarSupabaseFalso();
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
  });

  it("logado: carrega a carteira da nuvem, mostra o total real e o status sincronizado", async () => {
    clienteAtual = criarSupabaseFalso({ sessao: SESSAO, linhas: [{ doc_id: "ativos", valor: ATIVOS_NUVEM }] });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getAllByText(/R\$\s300,00/).length).toBeGreaterThan(0); // 3 × R$ 100 da nuvem, não o seed
    // abrir o Dashboard grava a foto do dia; o status volta a "sincronizado" quando a escrita termina
    await waitFor(() => expect(clienteAtual.upserts.flat().some((l) => l.doc_id === "snapshots")).toBe(true), { timeout: 3000 });
    expect(await screen.findByText("Sincronizado na nuvem", {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText("fulano")).toBeTruthy();
  });

  it("alteração feita em outro aparelho aparece na tela sem recarregar", async () => {
    clienteAtual = criarSupabaseFalso({ sessao: SESSAO, linhas: [{ doc_id: "ativos", valor: ATIVOS_NUVEM }] });
    render(<App />);
    await screen.findByRole("heading", { name: "Dashboard" });

    act(() => {
      clienteAtual.emitirMudanca({ doc_id: "ativos", valor: [{ ...ATIVOS_NUVEM[0], quantidade: 5 }] });
    });

    expect((await screen.findAllByText(/R\$\s500,00/)).length).toBeGreaterThan(0);
  });

  it("Sair volta ao login", async () => {
    clienteAtual = criarSupabaseFalso({ sessao: SESSAO, linhas: [{ doc_id: "ativos", valor: ATIVOS_NUVEM }] });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Sair" }));
    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
  });

  it("Sair é bloqueado se uma alteração não pôde ser salva (sem internet)", async () => {
    clienteAtual = criarSupabaseFalso({
      sessao: SESSAO,
      linhas: [{ doc_id: "aporte", valor: 100 }],
      erroUpsert: { message: "offline" },
    });
    render(<App />);
    await screen.findByRole("heading", { name: "Dashboard" });
    act(() => storage.salvarAporte(555)); // alteração local que não vai conseguir subir

    fireEvent.click(screen.getByRole("button", { name: "Sair" }));

    expect(await screen.findByText(/ainda não foram salvas na nuvem/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Entrar" })).toBeNull();
  });

  it("falha ao carregar a nuvem mostra o erro e permite tentar de novo", async () => {
    clienteAtual = criarSupabaseFalso({ sessao: SESSAO, erroSelect: { message: "sem internet" } });
    render(<App />);
    expect(await screen.findByText(/Não foi possível carregar sua carteira \(sem internet\)/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeTruthy();
  });
});
