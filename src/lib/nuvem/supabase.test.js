import { describe, it, expect, vi } from "vitest";
import { carregarDocs, enviarDocs, criarEscritor, assinarMudancas } from "./supabase";
import { criarSupabaseFalso } from "../../test/supabaseFalso";

const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe("carregarDocs", () => {
  it("devolve { docId: valor } só das chaves conhecidas", async () => {
    const cliente = criarSupabaseFalso({
      linhas: [
        { doc_id: "ativos", valor: [{ codigo: "ITUB3" }] },
        { doc_id: "aporte", valor: 500 },
        { doc_id: "intruso", valor: 1 },
      ],
    });
    expect(await carregarDocs(cliente)).toEqual({ ativos: [{ codigo: "ITUB3" }], aporte: 500 });
  });

  it("propaga erro do banco", async () => {
    const cliente = criarSupabaseFalso({ erroSelect: { message: "JWT expired" } });
    await expect(carregarDocs(cliente)).rejects.toMatchObject({ message: "JWT expired" });
  });
});

describe("enviarDocs / criarEscritor", () => {
  it("enviarDocs grava todas as chaves conhecidas numa chamada, com o user_id", async () => {
    const cliente = criarSupabaseFalso();
    await enviarDocs(cliente, "u1", { ativos: [], aporte: 10, outra: 1 });
    expect(cliente.upserts).toHaveLength(1);
    expect(cliente.upserts[0].map((l) => [l.user_id, l.doc_id, l.valor])).toEqual([
      ["u1", "ativos", []],
      ["u1", "aporte", 10],
    ]);
  });

  it("enviarDocs sem nada para enviar não chama o banco", async () => {
    const cliente = criarSupabaseFalso();
    await enviarDocs(cliente, "u1", {});
    expect(cliente.upserts).toHaveLength(0);
  });

  it("escritor faz upsert de um doc e lança em caso de erro", async () => {
    const ok = criarSupabaseFalso();
    await criarEscritor(ok, "u1")("aporte", 42);
    expect(ok.tabela.get("aporte")).toMatchObject({ user_id: "u1", valor: 42 });

    const falha = criarSupabaseFalso({ erroUpsert: { message: "offline" } });
    await expect(criarEscritor(falha, "u1")("aporte", 42)).rejects.toMatchObject({ message: "offline" });
  });
});

describe("assinarMudancas", () => {
  it("filtra pelo usuário e repassa o valor relido do banco", async () => {
    const cliente = criarSupabaseFalso();
    const aoMudar = vi.fn();
    assinarMudancas(cliente, "u1", aoMudar);
    const [canal] = cliente.canais;
    expect(canal.handlers[0].filtro).toMatchObject({ table: "carteira_docs", filter: "user_id=eq.u1" });

    cliente.emitirMudanca({ doc_id: "aporte", valor: 99 });
    await esperar();
    expect(aoMudar).toHaveBeenCalledWith("aporte", 99);
  });

  it("descarta a releitura se houve alteração local enquanto lia (valor poderia ser velho)", async () => {
    const cliente = criarSupabaseFalso();
    const aoMudar = vi.fn();
    let marca = 0;
    assinarMudancas(cliente, "u1", aoMudar, vi.fn(), () => marca);
    cliente.emitirMudanca({ doc_id: "aporte", valor: 1 });
    marca++; // alteração local entre o evento e a resposta da releitura
    await esperar();
    expect(aoMudar).not.toHaveBeenCalled();
  });

  it("ignora eventos de docs desconhecidos", async () => {
    const cliente = criarSupabaseFalso();
    const aoMudar = vi.fn();
    assinarMudancas(cliente, "u1", aoMudar);
    cliente.emitirMudanca({ doc_id: "outra", valor: 1 });
    await esperar();
    expect(aoMudar).not.toHaveBeenCalled();
  });

  it("avisa quando o canal falha e cancela removendo o canal", () => {
    const cliente = criarSupabaseFalso();
    const aoErro = vi.fn();
    const cancelar = assinarMudancas(cliente, "u1", vi.fn(), aoErro);
    const [canal] = cliente.canais;
    canal.cbStatus("CHANNEL_ERROR");
    expect(aoErro).toHaveBeenCalled();
    cancelar();
    expect(cliente.canais.size).toBe(0);
  });
});

describe("criarEscritor — banco sem a migração", () => {
  it("transforma a violação de CHECK num erro permanente com a instrução", async () => {
    const cliente = { from: () => ({ upsert: async () => ({ error: { code: "23514", message: "violates check" } }) }) };
    const erro = await criarEscritor(cliente, "u1")("snapshots", []).catch((e) => e);
    expect(erro.permanente).toBe(true);
    expect(erro.message).toMatch(/2026-12-02-novos-docs\.sql/);
  });
});
