import { describe, it, expect } from "vitest";
import {
  paraEmail,
  nomeExibicao,
  mensagemErroLogin,
  registrarFalha,
  segundosBloqueado,
  TENTATIVAS_INICIAL,
  MAX_TENTATIVAS,
  BLOQUEIO_MS,
} from "./auth";

describe("paraEmail", () => {
  it("completa o usuário com o domínio configurado", () => {
    expect(paraEmail("fulano", "exemplo.com")).toBe("fulano@exemplo.com");
  });

  it("normaliza espaços e maiúsculas", () => {
    expect(paraEmail("  FuLano ", "exemplo.com")).toBe("fulano@exemplo.com");
  });

  it("e-mail completo passa direto", () => {
    expect(paraEmail("Outro@Exemplo.com", "exemplo.com")).toBe("outro@exemplo.com");
  });

  it("sem domínio configurado ou vazio, devolve o texto limpo", () => {
    expect(paraEmail("fulano", "")).toBe("fulano");
    expect(paraEmail(undefined, "exemplo.com")).toBe("");
  });
});

describe("nomeExibicao", () => {
  it("mostra a parte antes do @", () => {
    expect(nomeExibicao("fulano@exemplo.com")).toBe("fulano");
    expect(nomeExibicao(undefined)).toBe("");
  });
});

describe("mensagemErroLogin", () => {
  it("credencial errada", () => {
    expect(mensagemErroLogin({ code: "invalid_credentials" })).toBe("Usuário ou senha inválidos.");
    expect(mensagemErroLogin({ message: "Invalid login credentials" })).toBe("Usuário ou senha inválidos.");
  });

  it("limite de tentativas do servidor", () => {
    expect(mensagemErroLogin({ status: 429 })).toMatch(/Muitas tentativas/);
  });

  it("sem rede", () => {
    expect(mensagemErroLogin({ name: "AuthRetryableFetchError", message: "Failed to fetch" })).toMatch(/Sem conexão/);
  });

  it("outros erros mostram a mensagem original", () => {
    expect(mensagemErroLogin({ message: "Email not confirmed" })).toBe("Não foi possível entrar: Email not confirmed");
  });
});

describe("registrarFalha / segundosBloqueado", () => {
  it("conta falhas sem bloquear antes do limite", () => {
    let estado = TENTATIVAS_INICIAL;
    for (let i = 1; i < MAX_TENTATIVAS; i++) {
      estado = registrarFalha(estado, 1000);
      expect(estado.falhas).toBe(i);
      expect(segundosBloqueado(estado, 1000)).toBe(0);
    }
  });

  it("bloqueia ao atingir o limite e libera após BLOQUEIO_MS", () => {
    let estado = TENTATIVAS_INICIAL;
    for (let i = 0; i < MAX_TENTATIVAS; i++) estado = registrarFalha(estado, 1000);
    expect(segundosBloqueado(estado, 1000)).toBe(BLOQUEIO_MS / 1000);
    expect(segundosBloqueado(estado, 1000 + BLOQUEIO_MS)).toBe(0);
  });

  it("não muta o estado recebido", () => {
    const estado = { falhas: 1, bloqueadoAte: 0 };
    registrarFalha(estado, 0);
    expect(estado).toEqual({ falhas: 1, bloqueadoAte: 0 });
  });
});
