// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { conectarCarteira } from "./conectarCarteira";
import { storage, desligarNuvem, persistencia } from "../storage";
import { criarSupabaseFalso } from "../../test/supabaseFalso";
import { ATIVOS_INICIAIS } from "../dadosIniciais";

const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => localStorage.clear());
afterEach(() => desligarNuvem());

describe("conectarCarteira", () => {
  it("nuvem com dados: usa a nuvem e ignora o localStorage do aparelho", async () => {
    localStorage.setItem("carteira:aporte", "1");
    const cliente = criarSupabaseFalso({ linhas: [{ doc_id: "aporte", valor: 387.01 }] });
    const { migrou } = await conectarCarteira(cliente, "u1");
    expect(migrou).toBe(false);
    expect(storage.carregarAporte(0)).toBe(387.01);
    expect(persistencia.status().modo).toBe("nuvem");
  });

  it("nuvem vazia + carteira local (PC): envia a local para a nuvem", async () => {
    localStorage.setItem("carteira:ativos", JSON.stringify([{ codigo: "ITUB3", quantidade: 10 }]));
    localStorage.setItem("carteira:historico", JSON.stringify([{ id: 1 }]));
    localStorage.setItem("carteira:brapiToken", JSON.stringify("segredo"));
    const cliente = criarSupabaseFalso();

    const { migrou } = await conectarCarteira(cliente, "u1");

    expect(migrou).toBe(true);
    expect([...cliente.tabela.keys()].sort()).toEqual(["ativos", "historico"]);
    expect(cliente.tabela.get("ativos").valor).toEqual([{ codigo: "ITUB3", quantidade: 10 }]);
    expect(storage.carregarAtivos([])).toEqual([{ codigo: "ITUB3", quantidade: 10 }]);
  });

  it("nuvem vazia + localStorage com a carteira de exemplo: não migra o exemplo como se fosse real", async () => {
    localStorage.setItem("carteira:ativos", JSON.stringify(ATIVOS_INICIAIS));
    const cliente = criarSupabaseFalso();
    const { migrou } = await conectarCarteira(cliente, "u1");
    expect(migrou).toBe(false);
    expect(cliente.tabela.size).toBe(0);
  });

  it("nuvem vazia e aparelho novo (celular): não grava a carteira de exemplo", async () => {
    const cliente = criarSupabaseFalso();
    const { migrou } = await conectarCarteira(cliente, "u1");
    expect(migrou).toBe(false);
    storage.salvarAtivos(storage.carregarAtivos([{ codigo: "EXEMPLO" }]));
    await esperar(700);
    expect(cliente.tabela.size).toBe(0);
  });

  it("alteração local vai para o banco; alteração de outro aparelho chega na memória", async () => {
    const cliente = criarSupabaseFalso({ linhas: [{ doc_id: "aporte", valor: 100 }] });
    await conectarCarteira(cliente, "u1");

    storage.salvarAporte(250);
    await esperar(700);
    expect(cliente.tabela.get("aporte").valor).toBe(250);

    cliente.emitirMudanca({ doc_id: "aporte", valor: 999 });
    await esperar();
    expect(storage.carregarAporte(0)).toBe(999);
  });

  it("desconectar envia o pendente, cancela o Realtime e volta ao modo local", async () => {
    const cliente = criarSupabaseFalso({ linhas: [{ doc_id: "aporte", valor: 100 }] });
    const { desconectar } = await conectarCarteira(cliente, "u1");
    storage.salvarAporte(300); // ainda esperando o agrupamento
    desconectar();
    await esperar(20);
    expect(cliente.tabela.get("aporte").valor).toBe(300);
    expect(cliente.canais.size).toBe(0);
    expect(persistencia.status().modo).toBe("local");
  });
});
