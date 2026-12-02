import { describe, it, expect } from "vitest";
import {
  concentracao,
  csvHistorico,
  csvPosicao,
  fonteCotacao,
  hhi,
  margemTeto,
  montarRelatorio,
  numeroCsv,
  textoCsv,
} from "./relatorio";

const METAS = { "Ações": 50, "FIIs": 30, "Renda Fixa": 0, "ETFs Brasil": 0, "ETFs USA": 10, "Criptomoedas": 10 };

// Total = 600 + 200 + 100 + 100 = 1000 → pesos 60%, 20%, 10%, 10%
const ATIVOS = [
  { codigo: "ITUB3", classe: "Ações", nota: 1, precoTeto: 25, cotacao: 30, quantidade: 20 }, // 600, 20% acima do teto
  { codigo: "MXRF11", classe: "FIIs", nota: 1, precoTeto: 12, cotacao: 10, quantidade: 20 }, // 200
  { codigo: "IVVB11", classe: "ETFs USA", nota: 1, precoTeto: 0, cotacao: 100, quantidade: 1 }, // 100, sem teto
  { codigo: "BTC", classe: "Criptomoedas", nota: 1, precoTeto: 0, cotacao: 1000, quantidade: 0.1 }, // 100
];

describe("hhi e concentracao", () => {
  it("calcula HHI como soma dos pesos ao quadrado", () => {
    // 0,6² + 0,2² + 0,1² + 0,1² = 0,36 + 0,04 + 0,01 + 0,01 = 0,42
    expect(hhi([600, 200, 100, 100])).toBeCloseTo(0.42, 10);
    expect(hhi([])).toBe(0);
  });

  it("nº efetivo de ativos é 1/HHI e o top-N soma os maiores pesos", () => {
    const c = concentracao([100, 600, 0, 200, 100]);
    expect(c.nAtivos).toBe(4);
    expect(c.nEfetivo).toBeCloseTo(1 / 0.42, 10);
    expect(c.top5).toBeCloseTo(1, 10);
    expect(concentracao([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]).top5).toBeCloseTo(0.5, 10);
  });

  it("carteira vazia não divide por zero", () => {
    expect(concentracao([])).toEqual({ top5: 0, top10: 0, hhi: 0, nEfetivo: 0, nAtivos: 0 });
  });
});

describe("margemTeto e fonteCotacao", () => {
  it("margem é cotação/teto − 1, e null sem teto", () => {
    expect(margemTeto({ cotacao: 30, precoTeto: 25 })).toBeCloseTo(0.2, 10);
    expect(margemTeto({ cotacao: 10, precoTeto: 12.5 })).toBeCloseTo(-0.2, 10);
    expect(margemTeto({ cotacao: 10, precoTeto: 0 })).toBeNull();
  });

  it("identifica a fonte da cotação pela mesma regra da atualização", () => {
    expect(fonteCotacao({ codigo: "BTC", classe: "Criptomoedas" })).toBe("CoinGecko");
    expect(fonteCotacao({ codigo: "ITUB3", classe: "Ações" })).toBe("brapi.dev");
    expect(fonteCotacao({ codigo: "CDB-XP-2028", classe: "Renda Fixa" })).toBe("Manual");
  });
});

describe("montarRelatorio", () => {
  const proventos = [
    { codigo: "ITUB3", classe: "Ações", status: "PAGO", valorEstimado: 12 },
    { codigo: "MXRF11", classe: "FIIs", status: "PAGO", valorEstimado: 2 },
    { codigo: "MXRF11", classe: "FIIs", status: "PREVISTO", valorEstimado: 1.8 },
  ];
  const r = montarRelatorio({ ativos: ATIVOS, metasClasse: METAS, aporte: 0, proventos });

  it("subtotais por classe e anexo fecham com o total", () => {
    expect(r.total).toBeCloseTo(1000, 10);
    expect(r.grupos.reduce((acc, g) => acc + g.subtotal, 0)).toBeCloseTo(r.total, 10);
    expect(r.classes.reduce((acc, c) => acc + c.valorAtual, 0)).toBeCloseTo(r.total, 10);
  });

  it("desvio por classe em p.p. e em R$", () => {
    const acoes = r.classes.find((c) => c.classe === "Ações");
    expect(acoes.desvioPct).toBeCloseTo(0.1, 10); // 60% − 50%
    expect(acoes.desvioValor).toBeCloseTo(100, 10); // 600 − 500
    const fiis = r.classes.find((c) => c.classe === "FIIs");
    expect(fiis.desvioValor).toBeCloseTo(-100, 10); // 200 − 300
  });

  it("realocação necessária é metade da soma dos desvios absolutos", () => {
    // |+10| + |−10| + 0 + 0 + 0 + 0 = 20 p.p. → 10%
    expect(r.realocacao).toBeCloseTo(0.1, 10);
  });

  it("lista ativos acima do teto, exposição ao dólar e ativos sem teto", () => {
    expect(r.acimaDoTeto.map((l) => l.codigo)).toEqual(["ITUB3"]);
    expect(r.pesoAcimaDoTeto).toBeCloseTo(0.6, 10);
    expect(r.semTeto).toBe(2);
    expect(r.exposicaoDolar).toBeCloseTo(0.2, 10); // ETFs USA 10% + Cripto 10%
  });

  it("yield de proventos é sobre o valor atual, não sobre o custo", () => {
    expect(r.proventos.recebidos).toBeCloseTo(14, 10);
    expect(r.proventos.previstos).toBeCloseTo(1.8, 10);
    expect(r.proventos.yieldRecebido).toBeCloseTo(0.014, 10);
    expect(r.classes.find((c) => c.classe === "Ações").yieldRecebido).toBeCloseTo(0.02, 10); // 12 / 600
  });

  it("resume em frases a classe mais abaixo, mais acima e o teto", () => {
    expect(r.frases.join(" ")).toMatch(/FIIs é a classe mais abaixo da meta/);
    expect(r.frases.join(" ")).toMatch(/Ações é a classe mais acima da meta/);
    expect(r.frases.join(" ")).toMatch(/1 ativo está acima do preço-teto/);
  });

  it("avisa quando as metas não somam 100%", () => {
    const torto = montarRelatorio({ ativos: ATIVOS, metasClasse: { ...METAS, "Ações": 40 } });
    expect(torto.metasValidas).toBe(false);
    expect(torto.frases[0]).toMatch(/somam 90,0%/);
  });

  it("carteira vazia gera relatório sem erro", () => {
    const vazio = montarRelatorio({ ativos: [], metasClasse: METAS });
    expect(vazio.total).toBe(0);
    expect(vazio.grupos).toEqual([]);
    expect(vazio.frases).toHaveLength(1);
  });

  it("inclui a sugestão do próximo aporte e os excluídos", () => {
    const comAporte = montarRelatorio({ ativos: ATIVOS, metasClasse: METAS, aporte: 300, excluidos: new Set(["BTC"]) });
    expect(comAporte.aporte.compras.map((l) => l.codigo)).toContain("MXRF11");
    expect(comAporte.aporte.compras.some((l) => l.codigo === "BTC")).toBe(false);
    expect(comAporte.aporte.excluidos).toEqual(["BTC"]);
    expect(comAporte.aporte.totalCompras + comAporte.aporte.sobra).toBeCloseTo(300, 10);
  });
});

describe("CSV", () => {
  it("números em precisão cheia com vírgula e sem notação científica", () => {
    expect(numeroCsv(1234.5)).toBe("1234,5");
    expect(numeroCsv(0.00000012)).toBe("0,00000012");
    expect(numeroCsv(12345.12345678)).toBe("12345,12345678");
    expect(numeroCsv(null)).toBe("");
    expect(numeroCsv(NaN)).toBe("");
  });

  it("escapa separador e aspas, e neutraliza fórmulas", () => {
    expect(textoCsv('CDB "XP"; 2028')).toBe('"CDB ""XP""; 2028"');
    expect(textoCsv("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(textoCsv("Ações")).toBe("Ações");
  });

  it("CSV da posição tem cabeçalho e uma linha por ativo, em %", () => {
    const linhas = csvPosicao(montarRelatorio({ ativos: ATIVOS, metasClasse: METAS })).split("\r\n");
    expect(linhas[0]).toBe(
      "Código;Classe;Quantidade;Cotação (R$);Valor (R$);% na classe;% na carteira;% meta na carteira;Desvio (p.p.);Nota;Preço-teto (R$);Margem até o teto (%);Fonte da cotação;Preço médio (R$);Custo (R$);Resultado não realizado (R$)"
    );
    expect(linhas).toHaveLength(ATIVOS.length + 1);
    expect(linhas[1]).toBe("ITUB3;Ações;20;30;600;100;60;50;10;1;25;20;brapi.dev;;;");
  });

  it("CSV do histórico", () => {
    const csv = csvHistorico([{ data: "2026-12-01T10:00:00.000Z", tipo: "compra", codigo: "ITUB3", classe: "Ações", quantidade: 2, cotacao: 30.5, valor: 61 }]);
    expect(csv.split("\r\n")[1]).toBe("2026-12-01T10:00:00.000Z;compra;ITUB3;Ações;2;30,5;61");
  });
});

describe("rentabilidade sobre o preço médio", () => {
  const comPm = ATIVOS.map((a) => (a.codigo === "ITUB3" ? { ...a, precoMedio: 25 } : a.codigo === "MXRF11" ? { ...a, precoMedio: 12.5 } : a));
  const proventos = [{ codigo: "ITUB3", classe: "Ações", status: "PAGO", valorEstimado: 50 }];
  const r = montarRelatorio({ ativos: comPm, metasClasse: METAS, proventos });

  it("soma custo e resultado só dos ativos com preço médio", () => {
    // ITUB3: custo 500, valor 600; MXRF11: custo 250, valor 200 → custo 750, valor 800
    expect(r.rentabilidade.custo).toBeCloseTo(750, 10);
    expect(r.rentabilidade.resultado).toBeCloseTo(50, 10);
    expect(r.rentabilidade.resultadoPct).toBeCloseTo(50 / 750, 10);
    expect(r.rentabilidade.nSemPrecoMedio).toBe(2);
    expect(r.rentabilidade.porClasse.find((c) => c.classe === "FIIs").resultado).toBeCloseTo(-50, 10);
  });

  it("yield on cost usa só proventos de ativos com preço médio", () => {
    expect(r.rentabilidade.yieldOnCost).toBeCloseTo(50 / 750, 10);
  });

  it("CSV traz preço médio, custo e resultado", () => {
    expect(csvPosicao(r).split("\r\n")[1]).toMatch(/;brapi\.dev;25;500;100$/);
  });

  it("sem nenhum preço médio, não há resultado", () => {
    const semPm = montarRelatorio({ ativos: ATIVOS, metasClasse: METAS });
    expect(semPm.rentabilidade.nComPrecoMedio).toBe(0);
    expect(semPm.rentabilidade.resultadoPct).toBeNull();
  });
});

describe("alertas de desvio", () => {
  it("lista classes fora da banda e ativos acima do limite, mesmo com as regras desligadas", () => {
    const r = montarRelatorio({ ativos: ATIVOS, metasClasse: METAS, parametros: { bandaPp: 5, limiteAtivoPct: 50 } });
    expect(r.foraDaBanda.map((c) => c.classe)).toEqual(["Ações", "FIIs"]); // +10 e −10 p.p.
    expect(r.acimaDoLimite.map((l) => l.codigo)).toEqual(["ITUB3"]); // 60% > 50%
    expect(r.frases.join(" ")).toMatch(/Fora da banda de ±5,0 p\.p\.: Ações \(\+10,0 p\.p\.\), FIIs \(-10,0 p\.p\.\)/);
    expect(r.frases.join(" ")).toMatch(/ITUB3 passa do limite de 50% por ativo/);
  });
});
