// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Login from "./Login";
import { AuthProvider, useAuth } from "../lib/AuthContext";
import { MAX_TENTATIVAS } from "../lib/auth";
import { desligarNuvem } from "../lib/storage";
import { criarSupabaseFalso } from "../test/supabaseFalso";

const SENHA_TESTE = "senha-de-teste";

function Portao() {
  const { carregando, sessao, usuario, sair } = useAuth();
  if (carregando) return <p>Verificando…</p>;
  if (!sessao) return <Login />;
  return (
    <div>
      <span>Logado como {usuario}</span>
      <button onClick={sair}>Sair</button>
    </div>
  );
}

function renderizar(cliente) {
  return render(
    <AuthProvider cliente={cliente} dominio="exemplo.com">
      <Portao />
    </AuthProvider>
  );
}

async function preencher(usuario, senha) {
  fireEvent.change(await screen.findByLabelText("Usuário"), { target: { value: usuario } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: senha } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

let cliente;
beforeEach(() => {
  cliente = criarSupabaseFalso({ usuarios: { "fulano@exemplo.com": SENHA_TESTE } });
});
afterEach(() => desligarNuvem());

describe("Login (Supabase)", () => {
  it("sem sessão salva mostra o formulário", async () => {
    renderizar(cliente);
    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
    expect(screen.getByLabelText("Senha").getAttribute("type")).toBe("password");
  });

  it("exige usuário e senha antes de chamar o servidor", async () => {
    renderizar(cliente);
    fireEvent.click(await screen.findByRole("button", { name: "Entrar" }));
    expect(screen.getByRole("alert").textContent).toBe("Informe usuário e senha.");
  });

  it("entra só com o usuário (completa o domínio) e mostra o nome", async () => {
    renderizar(cliente);
    await preencher("fulano", SENHA_TESTE);
    expect(await screen.findByText("Logado como fulano")).toBeTruthy();
  });

  it("senha errada mostra erro e limpa a senha", async () => {
    renderizar(cliente);
    await preencher("fulano", "errada");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Usuário ou senha inválidos."));
    expect(screen.getByLabelText("Senha").value).toBe("");
  });

  it(`bloqueia após ${MAX_TENTATIVAS} senhas erradas`, async () => {
    renderizar(cliente);
    for (let i = 0; i < MAX_TENTATIVAS; i++) {
      await preencher("fulano", "errada");
      await waitFor(() => expect(screen.getByRole("button", { name: "Entrar" }).disabled).toBe(false));
    }
    expect(screen.getByRole("alert").textContent).toMatch(/Muitas tentativas/);
    await preencher("fulano", SENHA_TESTE); // nem a senha certa passa durante o bloqueio
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Aguarde \d+s/));
    expect(screen.queryByText(/Logado como/)).toBeNull();
  });

  it("sessão salva pula o login; Sair volta para o login", async () => {
    const comSessao = criarSupabaseFalso({ sessao: { user: { id: "u1", email: "fulano@exemplo.com" } } });
    renderizar(comSessao);
    fireEvent.click(await screen.findByRole("button", { name: "Sair" }));
    expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
  });
});
