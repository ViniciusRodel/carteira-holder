import { describe, it, expect, vi, afterEach } from "vitest";
import {
  converterSerieBcb,
  escadaVencimentos,
  exposicaoFgc,
  fatorCdi,
  fatorIpca,
  sugerirEmissor,
  valorNaCurva,
  cobertoPeloFgc,
  FGC_LIMITE_INSTITUICAO,
} from "./rendaFixa";
import { buscarFocusIpca, buscarSerieBcb } from "./bcb";

// 3 dias úteis de CDI a 0,05% a.d.
const CDI = [
  { data: "2026-11-26", valor: 0.05 },
  { data: "2026-11-27", valor: 0.05 },
  { data: "2026-11-30", valor: 0.05 },
];

describe("converterSerieBcb", () => {
  it("troca dd/mm/aaaa por ISO e texto por número, descartando lixo", () => {
    expect(converterSerieBcb([{ data: "27/11/2026", valor: "0.050788" }, { data: "x", valor: "1" }])).toEqual([
      { data: "2026-11-27", valor: 0.050788 },
    ]);
    expect(converterSerieBcb(null)).toEqual([]);
  });
});

describe("valor na curva", () => {
  it("CDI: produto dos fatores diários a % do CDI, desde a aplicação", () => {
    expect(fatorCdi(CDI, "2026-11-27", 100)).toBeCloseTo(1.0005 ** 2, 12);
    const v = valorNaCurva({ indexador: "CDI", taxa: 110, dataAplicacao: "2026-11-26", valorAplicado: 1000 }, { cdi: CDI });
    expect(v).toBeCloseTo(1000 * 1.00055 ** 3, 9);
  });

  it("prefixado: (1 + taxa)^(dias úteis/252)", () => {
    const v = valorNaCurva({ indexador: "PRE", taxa: 12, dataAplicacao: "2026-11-26", valorAplicado: 1000 }, { cdi: CDI });
    expect(v).toBeCloseTo(1000 * 1.12 ** (3 / 252), 9);
  });

  it("IPCA+: IPCA dos meses seguintes à aplicação × juro real prefixado", () => {
    const ipca = [
      { data: "2026-09-01", valor: 0.5 },
      { data: "2026-10-01", valor: 0.2 },
    ];
    expect(fatorIpca(ipca, "2026-09-15")).toBeCloseTo(1.002, 12);
    const v = valorNaCurva({ indexador: "IPCA", taxa: 6, dataAplicacao: "2026-09-15", valorAplicado: 1000 }, { cdi: CDI, ipca });
    expect(v).toBeCloseTo(1000 * 1.002 * 1.06 ** (3 / 252), 9);
  });

  it("sem os campos necessários não calcula", () => {
    expect(valorNaCurva({ indexador: "CDI", taxa: 100, valorAplicado: 1000 }, { cdi: CDI })).toBeNull();
    expect(valorNaCurva({ codigo: "FGTS" }, { cdi: CDI })).toBeNull();
  });
});

describe("FGC e vencimentos", () => {
  it("sugere o emissor a partir do nome do título", () => {
    expect(sugerirEmissor("CDB BANCO C 119% CDI 2027")).toBe("BANCO C");
    expect(sugerirEmissor("CDB BANCO A LIQUIDEZ DIÁRIA")).toBe("BANCO A");
    expect(sugerirEmissor("TESOURO IPCA+ 2029")).toBe("");
  });

  it("só CDB/RDB/LCI/LCA/LC são cobertos, a menos que o usuário marque", () => {
    expect(cobertoPeloFgc({ codigo: "LCI BANCO X" })).toBe(true);
    expect(cobertoPeloFgc({ codigo: "TESOURO SELIC 2029" })).toBe(false);
    expect(cobertoPeloFgc({ codigo: "CAIXINHA BANCO A", fgc: true })).toBe(true);
  });

  it("soma por emissor e aponta o excedente acima do limite", () => {
    const ativos = [
      { codigo: "CDB BANCO A 118% CDI", classe: "Renda Fixa", cotacao: 200000, quantidade: 1 },
      { codigo: "LCA BANCO A 95% CDI", classe: "Renda Fixa", cotacao: 100000, quantidade: 1 },
      { codigo: "CDB BANCO B 110% CDI", classe: "Renda Fixa", cotacao: 50000, quantidade: 1, emissor: "Banco B" },
      { codigo: "TESOURO SELIC 2029", classe: "Renda Fixa", cotacao: 900000, quantidade: 1 },
    ];
    const exp = exposicaoFgc(ativos);
    expect(exp.map((e) => e.emissor)).toEqual(["BANCO A", "BANCO B"]);
    expect(exp[0].valor).toBe(300000);
    expect(exp[0].excedente).toBe(300000 - FGC_LIMITE_INSTITUICAO);
    expect(exp[1].excedente).toBe(0);
  });

  it("agrupa a renda fixa por ano de vencimento", () => {
    const escada = escadaVencimentos([
      { classe: "Renda Fixa", cotacao: 10, quantidade: 1, vencimento: "2029-05-15" },
      { classe: "Renda Fixa", cotacao: 5, quantidade: 1, vencimento: "2027-01-01" },
      { classe: "Renda Fixa", cotacao: 7, quantidade: 1 },
      { classe: "Renda Fixa", cotacao: 3, quantidade: 1, vencimento: "2029-12-01" },
    ]);
    expect(escada).toEqual([
      { ano: "2027", valor: 5 },
      { ano: "2029", valor: 13 },
      { ano: "Sem vencimento", valor: 7 },
    ]);
  });
});

describe("APIs do Banco Central", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("busca a série em janelas de até 10 anos e trata 404 como janela vazia", async () => {
    const urls = [];
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      urls.push(url);
      if (urls.length === 1) return new Response(JSON.stringify([{ data: "02/01/2014", valor: "0.04" }]));
      return new Response("{}", { status: 404 });
    }));
    const serie = await buscarSerieBcb(12, "2014-01-01", "2026-12-02");
    expect(urls[0]).toContain("dataInicial=01/01/2014&dataFinal=01/01/2023");
    expect(urls[1]).toContain("dataInicial=02/01/2023&dataFinal=02/12/2026");
    expect(serie).toEqual([{ data: "2014-01-02", valor: 0.04 }]);
  });

  it("falha com o código HTTP quando o Banco Central erra", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    await expect(buscarSerieBcb(12, "2026-01-01", "2026-02-01")).rejects.toThrow("HTTP 500");
  });

  it("Focus: pega a mediana do ano mais distante do último boletim, base de cálculo 0", async () => {
    const value = [
      { Data: "2026-11-27", DataReferencia: "2026", baseCalculo: 0, Mediana: 5.17 },
      { Data: "2026-11-27", DataReferencia: "2030", baseCalculo: 0, Mediana: 3.925 },
      { Data: "2026-11-27", DataReferencia: "2030", baseCalculo: 1, Mediana: 3.5 },
      { Data: "2026-11-26", DataReferencia: "2031", baseCalculo: 0, Mediana: 9 },
    ];
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ value }))));
    expect(await buscarFocusIpca()).toEqual({ ano: "2030", mediana: 3.925, data: "2026-11-27" });
  });
});
