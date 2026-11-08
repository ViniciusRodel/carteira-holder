// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { storage, usarNuvem, desligarNuvem, persistencia, aplicarRemoto } from "./storage";

beforeEach(() => {
  localStorage.clear();
});

describe("carregar* / salvar* — round-trip básico por entidade", () => {
  it("ativos", () => {
    const ativos = [{ codigo: "A", classe: "Ações", nota: 1, precoTeto: 0, cotacao: 10, quantidade: 5 }];
    storage.salvarAtivos(ativos);
    expect(storage.carregarAtivos([])).toEqual(ativos);
  });

  it("metasClasse", () => {
    const metas = { Ações: 30, FIIs: 70 };
    storage.salvarMetasClasse(metas);
    expect(storage.carregarMetasClasse({})).toEqual(metas);
  });

  it("aporte", () => {
    storage.salvarAporte(2500);
    expect(storage.carregarAporte(0)).toBe(2500);
  });

  it("excluidos", () => {
    storage.salvarExcluidos(["A", "B"]);
    expect(storage.carregarExcluidos([])).toEqual(["A", "B"]);
  });

  it("brapiToken", () => {
    storage.salvarBrapiToken("meu-token");
    expect(storage.carregarBrapiToken()).toBe("meu-token");
  });

  it("historico", () => {
    const historico = [{ codigo: "A", tipo: "compra", data: "2026-01-01T00:00:00.000Z" }];
    storage.salvarHistorico(historico);
    expect(storage.carregarHistorico()).toEqual(historico);
  });
});

describe("fallback quando não há valor salvo", () => {
  it("retorna o fallback informado quando a chave não existe", () => {
    expect(storage.carregarAtivos("FALLBACK_ATIVOS")).toBe("FALLBACK_ATIVOS");
    expect(storage.carregarMetasClasse("FALLBACK_METAS")).toBe("FALLBACK_METAS");
    expect(storage.carregarAporte(1000)).toBe(1000);
    expect(storage.carregarExcluidos(["default"])).toEqual(["default"]);
  });

  it("carregarBrapiToken retorna string vazia quando não há token salvo (sem precisar de fallback explícito)", () => {
    expect(storage.carregarBrapiToken()).toBe("");
  });

  it("carregarHistorico retorna array vazio quando não há histórico salvo", () => {
    expect(storage.carregarHistorico()).toEqual([]);
  });
});

describe("resiliência a dados corrompidos", () => {
  it("retorna o fallback quando o JSON salvo está corrompido, em vez de lançar", () => {
    localStorage.setItem("carteira:ativos", "{isso não é json válido");
    expect(() => storage.carregarAtivos([{ codigo: "FALLBACK" }])).not.toThrow();
    expect(storage.carregarAtivos([{ codigo: "FALLBACK" }])).toEqual([{ codigo: "FALLBACK" }]);
  });

  it("não lança quando localStorage.setItem falha (ex: quota excedida ou modo privado)", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError");
    });
    expect(() => storage.salvarAtivos([{ codigo: "X" }])).not.toThrow();
    spy.mockRestore();
  });

  it("não lança quando localStorage.getItem falha", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("acesso negado");
    });
    expect(() => storage.carregarAtivos("fallback")).not.toThrow();
    expect(storage.carregarAtivos("fallback")).toBe("fallback");
    spy.mockRestore();
  });
});

describe("limparTudo", () => {
  it("remove exatamente as chaves do namespace carteira:, sem tocar em chaves externas", () => {
    localStorage.setItem("outraApp:config", "mantido");
    storage.salvarAtivos([{ codigo: "A" }]);
    storage.salvarMetasClasse({ Ações: 100 });
    storage.salvarAporte(500);
    storage.salvarExcluidos(["A"]);
    storage.salvarBrapiToken("tok");
    storage.salvarHistorico([{ codigo: "A" }]);

    storage.limparTudo();

    expect(localStorage.getItem("carteira:ativos")).toBeNull();
    expect(localStorage.getItem("carteira:metasClasse")).toBeNull();
    expect(localStorage.getItem("carteira:aporte")).toBeNull();
    expect(localStorage.getItem("carteira:excluidos")).toBeNull();
    expect(localStorage.getItem("carteira:brapiToken")).toBeNull();
    expect(localStorage.getItem("carteira:historico")).toBeNull();
    expect(localStorage.getItem("outraApp:config")).toBe("mantido");
  });
});

describe("storage — modo nuvem (Artifact)", () => {
  afterEach(() => desligarNuvem());

  it("lê da cópia hidratada do banco e grava via gravador, sem tocar o localStorage", () => {
    const gravar = vi.fn();
    usarNuvem({ dados: { ativos: [{ codigo: "BBAS3" }], aporte: 250 }, criarGravador: () => ({ gravar, temPendente: () => false }) });

    expect(storage.carregarAtivos([])).toEqual([{ codigo: "BBAS3" }]);
    expect(storage.carregarAporte(1000)).toBe(250);
    expect(storage.carregarHistorico()).toEqual([]); // ausente no banco -> fallback

    storage.salvarAporte(300);
    expect(gravar).toHaveBeenCalledWith("aporte", 300);
    expect(storage.carregarAporte(0)).toBe(300);
    expect(localStorage.getItem("carteira:aporte")).toBeNull();
  });

  it("não regrava um valor que não mudou", () => {
    const gravar = vi.fn();
    usarNuvem({ dados: { aporte: 250 }, criarGravador: () => ({ gravar, temPendente: () => false }) });
    storage.salvarAporte(250);
    expect(gravar).not.toHaveBeenCalled();
  });

  it("token da brapi continua só no localStorage", () => {
    const gravar = vi.fn();
    usarNuvem({ dados: {}, criarGravador: () => ({ gravar, temPendente: () => false }) });
    storage.salvarBrapiToken("segredo");
    expect(gravar).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("carteira:brapiToken"))).toBe("segredo");
  });

  it("expõe o status para a sidebar", () => {
    let aoMudar;
    usarNuvem({ dados: {}, criarGravador: (fn) => { aoMudar = fn; return { gravar: vi.fn(), temPendente: () => false }; } });
    const ouvinte = vi.fn();
    const cancelar = persistencia.assinar(ouvinte);
    aoMudar({ salvando: true, erro: null });
    expect(persistencia.status()).toEqual({ modo: "nuvem", salvando: true, erro: null });
    expect(ouvinte).toHaveBeenCalled();
    cancelar();
  });
});

describe("storage — nuvem: banco vazio e mudanças remotas", () => {
  afterEach(() => desligarNuvem());

  it("banco vazio: devolve o padrão e NÃO grava a carteira de exemplo na nuvem", () => {
    const gravar = vi.fn();
    usarNuvem({ dados: {}, criarGravador: () => ({ gravar, temPendente: () => false }) });
    const padrao = [{ codigo: "EXEMPLO" }];
    const lido = storage.carregarAtivos(padrao);
    storage.salvarAtivos(lido); // o efeito de salvar do Context roda logo após montar
    expect(gravar).not.toHaveBeenCalled();
  });

  it("aplicarRemoto atualiza a memória e avisa os assinantes", () => {
    usarNuvem({ dados: { aporte: 100 }, criarGravador: () => ({ gravar: vi.fn(), temPendente: () => false }) });
    const ouvinte = vi.fn();
    const cancelar = persistencia.assinarRemoto(ouvinte);
    aplicarRemoto("aporte", 200);
    expect(ouvinte).toHaveBeenCalledWith("aporte");
    expect(storage.carregarAporte(0)).toBe(200);
    aplicarRemoto("aporte", 200); // igual: não avisa de novo
    expect(ouvinte).toHaveBeenCalledTimes(1);
    cancelar();
  });

  it("aplicarRemoto não sobrescreve escrita local pendente", () => {
    usarNuvem({ dados: { aporte: 100 }, criarGravador: () => ({ gravar: vi.fn(), temPendente: () => true }) });
    aplicarRemoto("aporte", 999);
    expect(storage.carregarAporte(0)).toBe(100);
  });
});
