import { describe, it, expect } from "vitest";
import { fluxoLiquido, registrarSnapshot, resumoEvolucao, MAX_SNAPSHOTS } from "./snapshots";

const dia = (iso) => new Date(`${iso}T15:00:00Z`); // meio da tarde: mesma data em UTC e no Brasil

describe("snapshots", () => {
  it("primeira foto conta o patrimônio inteiro como aporte", () => {
    const s = registrarSnapshot([], { agora: dia("2026-12-01"), total: 1000, porClasse: {}, historico: [] });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ data: "2026-12-01", total: 1000, aportes: 1000 });
  });

  it("acumula compras − vendas desde a foto anterior; o resto é valorização", () => {
    let s = registrarSnapshot([], { agora: dia("2026-12-01"), total: 1000, porClasse: {}, historico: [] });
    const historico = [
      { data: "2026-12-02T10:00:00.000Z", tipo: "compra", valor: 300 },
      { data: "2026-12-02T11:00:00.000Z", tipo: "venda", valor: 100 },
      { data: "2026-11-30T10:00:00.000Z", tipo: "compra", valor: 999 }, // antes da 1ª foto: já está no total
    ];
    s = registrarSnapshot(s, { agora: dia("2026-12-03"), total: 1250, porClasse: {}, historico });
    expect(s[1].aportes).toBe(1200);
    expect(resumoEvolucao(s)).toMatchObject({ aportesNoPeriodo: 200, valorizacao: 50, patrimonio: 1250 });
    expect(resumoEvolucao(s).valorizacaoPct).toBeCloseTo(50 / 1200, 12);
  });

  it("uma foto por dia: a de hoje é substituída, sem contar o fluxo duas vezes", () => {
    const historico = [{ data: "2026-12-02T10:00:00.000Z", tipo: "compra", valor: 300 }];
    let s = registrarSnapshot([], { agora: dia("2026-12-01"), total: 1000, porClasse: {}, historico: [] });
    s = registrarSnapshot(s, { agora: new Date("2026-12-02T12:00:00Z"), total: 1300, porClasse: {}, historico });
    s = registrarSnapshot(s, { agora: new Date("2026-12-02T16:00:00Z"), total: 1310, porClasse: {}, historico });
    expect(s).toHaveLength(2);
    expect(s[1]).toMatchObject({ total: 1310, aportes: 1300 });
    const deNovo = registrarSnapshot(s, { agora: new Date("2026-12-02T18:00:00Z"), total: 1310, porClasse: {}, historico });
    expect(deNovo).toBe(s);
  });

  it("carteira vazia não gera foto e o limite corta as mais antigas", () => {
    expect(registrarSnapshot([], { agora: dia("2026-12-01"), total: 0, porClasse: {}, historico: [] })).toEqual([]);
    const muitas = Array.from({ length: MAX_SNAPSHOTS }, (_, i) => ({ data: `2020-01-${i}`, em: "2020", total: 1, aportes: 1 }));
    const s = registrarSnapshot(muitas, { agora: dia("2026-12-01"), total: 5, porClasse: {}, historico: [] });
    expect(s).toHaveLength(MAX_SNAPSHOTS);
    expect(s.at(-1).data).toBe("2026-12-01");
  });

  it("fluxo líquido só no intervalo (desde, até]", () => {
    const h = [
      { data: "2026-12-01T00:00:00.000Z", tipo: "compra", valor: 10 },
      { data: "2026-12-02T00:00:00.000Z", tipo: "compra", valor: 20 },
    ];
    expect(fluxoLiquido(h, "2026-12-01T00:00:00.000Z", "2026-12-02T00:00:00.000Z")).toBe(20);
  });

  it("sem duas fotos não há evolução", () => {
    expect(resumoEvolucao([])).toBeNull();
  });
});
