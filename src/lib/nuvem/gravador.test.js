import { describe, it, expect } from "vitest";
import { criarGravador } from "./gravador";

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function criarEscritorFalso({ atraso = 0, falhar } = {}) {
  const escritas = [];
  let emAndamento = 0;
  let maximoParalelo = 0;
  async function escrever(docId, valor) {
    emAndamento++;
    maximoParalelo = Math.max(maximoParalelo, emAndamento);
    try {
      if (atraso) await esperar(atraso);
      if (falhar?.(docId, valor)) throw new Error("offline");
      escritas.push({ docId, valor });
    } finally {
      emAndamento--;
    }
  }
  return { escrever, escritas, maximoParalelo: () => maximoParalelo };
}

describe("criarGravador", () => {
  it("agrupa uma rajada de alterações numa única escrita com o valor final", async () => {
    const e = criarEscritorFalso();
    const { gravar } = criarGravador(e.escrever, { esperaMs: 10 });
    gravar("aporte", 1);
    gravar("aporte", 12);
    gravar("aporte", 123);
    await esperar(40);
    expect(e.escritas).toEqual([{ docId: "aporte", valor: 123 }]);
  });

  it("nunca escreve o mesmo documento em paralelo; o valor mais novo vence", async () => {
    const e = criarEscritorFalso({ atraso: 15 });
    const { gravar } = criarGravador(e.escrever, { esperaMs: 0 });
    gravar("historico", ["a"]);
    await esperar(5);
    gravar("historico", ["a", "b"]);
    await esperar(5);
    gravar("historico", ["a", "b", "c"]);
    await esperar(80);
    expect(e.maximoParalelo()).toBe(1);
    expect(e.escritas.at(-1).valor).toEqual(["a", "b", "c"]);
  });

  it("temPendente acompanha a fila até a confirmação", async () => {
    const { gravar, temPendente } = criarGravador(criarEscritorFalso().escrever, { esperaMs: 0 });
    expect(temPendente("aporte")).toBe(false);
    gravar("aporte", 1);
    expect(temPendente("aporte")).toBe(true);
    await esperar(20);
    expect(temPendente("aporte")).toBe(false);
  });

  it("reporta salvando -> salvo pelo callback de status", async () => {
    const status = [];
    const { gravar } = criarGravador(criarEscritorFalso().escrever, { esperaMs: 0, aoMudarStatus: (s) => status.push(s) });
    gravar("aporte", 10);
    await esperar(20);
    expect(status[0]).toEqual({ salvando: true, erro: null });
    expect(status.at(-1)).toEqual({ salvando: false, erro: null });
  });

  it("falha (ex: sem internet) mostra erro e tenta de novo depois, sem perder o valor", async () => {
    let offline = true;
    const e = criarEscritorFalso({ falhar: () => offline });
    const status = [];
    const { gravar } = criarGravador(e.escrever, {
      esperaMs: 0,
      esperaRetentativaMs: 20,
      aoMudarStatus: (s) => status.push(s),
    });
    gravar("ativos", ["X"]);
    await esperar(10);
    expect(status.at(-1).erro).toMatch(/offline/);
    offline = false;
    await esperar(40);
    expect(e.escritas).toEqual([{ docId: "ativos", valor: ["X"] }]);
    expect(status.at(-1).erro).toBeNull();
  });

  it("descarregar envia na hora o que esperava o agrupamento e confirma sucesso", async () => {
    const e = criarEscritorFalso();
    const { gravar, descarregar } = criarGravador(e.escrever, { esperaMs: 10_000 });
    gravar("aporte", 5);
    expect(await descarregar()).toBe(true);
    expect(e.escritas).toEqual([{ docId: "aporte", valor: 5 }]);
  });

  it("descarregar devolve false quando algo não pôde ser salvo (ex: offline)", async () => {
    const e = criarEscritorFalso({ falhar: () => true });
    const { gravar, descarregar, temPendente } = criarGravador(e.escrever, { esperaMs: 10_000, esperaRetentativaMs: 10_000 });
    gravar("aporte", 5);
    expect(await descarregar()).toBe(false);
    expect(temPendente("aporte")).toBe(true);
  });
});

describe("criarGravador — erro permanente", () => {
  it("não tenta de novo, avisa e não trava o descarregar (logout)", async () => {
    let tentativas = 0;
    const status = [];
    const escrever = async () => {
      tentativas++;
      throw Object.assign(new Error("o banco ainda não aceita"), { permanente: true });
    };
    const { gravar, descarregar } = criarGravador(escrever, { esperaMs: 0, esperaRetentativaMs: 5, aoMudarStatus: (s) => status.push(s) });
    gravar("snapshots", []);
    await esperar(30);
    expect(tentativas).toBe(1);
    expect(status.at(-1).erro).toMatch(/o banco ainda não aceita/);
    expect(await descarregar()).toBe(true);
  });
});
