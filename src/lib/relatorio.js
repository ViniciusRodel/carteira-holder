/**
 * lib/relatorio.js
 * Cálculos puros do Relatório da Carteira (tela /relatorio) e montagem dos CSVs.
 * Tudo em precisão cheia; arredondamento só na exibição (formato.js).
 * Nada aqui estima o que o app não guarda (preço médio, datas de compra, benchmarks).
 */

import {
  calcularRebalanceamento,
  PARAMETROS_PADRAO,
  metasClasseValidas,
  percentualAtivoNaClasse,
  resultadoAtivo,
  resumoPorClasse,
  somaMetasClasse,
} from "./calculos";
import { REGEX_B3 } from "./CarteiraContext";
import { formatarMoeda, formatarNumero, formatarPercentual, formatarPontos } from "./formato";

/** Classes cujo preço acompanha o dólar (exposição cambial aproximada, feita por classe). */
export const CLASSES_DOLARIZADAS = ["ETFs USA", "Criptomoedas"];

const soma = (lista) => lista.reduce((acc, v) => acc + v, 0);

/** Mesma regra de CarteiraContext: cripto na CoinGecko, ticker B3 na brapi.dev, o resto é digitado. */
export function fonteCotacao(ativo) {
  if (ativo.classe === "Criptomoedas") return "CoinGecko";
  if (REGEX_B3.test(ativo.codigo)) return "brapi.dev";
  return "Manual";
}

/** Índice Herfindahl-Hirschman: Σ wᵢ², com wᵢ = valorᵢ / Σ valores. 1 = tudo num ativo. */
export function hhi(valores) {
  const total = soma(valores);
  if (total <= 0) return 0;
  return soma(valores.map((v) => (v / total) ** 2));
}

/** Peso dos maiores ativos, HHI e nº efetivo de ativos (1 / HHI). */
export function concentracao(valores) {
  const positivos = valores.filter((v) => v > 0).sort((a, b) => b - a);
  const total = soma(positivos);
  const pesoTop = (n) => (total > 0 ? soma(positivos.slice(0, n)) / total : 0);
  const indice = hhi(positivos);
  return {
    top5: pesoTop(5),
    top10: pesoTop(10),
    hhi: indice,
    nEfetivo: indice > 0 ? 1 / indice : 0,
    nAtivos: positivos.length,
  };
}

/** Quanto a cotação está acima (+) ou abaixo (−) do preço-teto. null sem teto definido. */
export function margemTeto(ativo) {
  return ativo.precoTeto > 0 ? ativo.cotacao / ativo.precoTeto - 1 : null;
}

function somaProventos(proventos, filtro) {
  return soma(proventos.filter(filtro).map((p) => p.valorEstimado || 0));
}

/**
 * Monta todos os números do relatório a partir do estado da carteira.
 * `proventos` é a lista já cruzada com a quantidade atual (CarteiraContext.proventos).
 */
export function montarRelatorio({ ativos, metasClasse, aporte = 0, excluidos = new Set(), proventos = [], historico = [], parametros = PARAMETROS_PADRAO }) {
  const regras = { ...PARAMETROS_PADRAO, ...parametros };
  const linhas = calcularRebalanceamento(ativos, metasClasse, aporte, excluidos, regras).map((l) => ({
    ...l,
    pctClasse: percentualAtivoNaClasse(ativos, l),
    margemTeto: margemTeto(l),
    fonte: fonteCotacao(l),
    ...resultadoAtivo(l),
  }));
  const total = soma(linhas.map((l) => l.valorInvestido));
  const comPosicao = linhas.filter((l) => l.valorInvestido > 0);

  const classes = resumoPorClasse(ativos, metasClasse).map((r) => {
    const doGrupo = comPosicao.filter((l) => l.classe === r.classe);
    const conc = concentracao(doGrupo.map((l) => l.valorInvestido));
    const recebidos = somaProventos(proventos, (p) => p.classe === r.classe && p.status === "PAGO");
    const previstos = somaProventos(proventos, (p) => p.classe === r.classe && p.status === "PREVISTO");
    return {
      ...r,
      desvioPct: r.pctAtual - r.pctMeta,
      desvioValor: r.valorAtual - r.pctMeta * total,
      nAtivos: doGrupo.length,
      nEfetivo: conc.nEfetivo,
      proventosRecebidos: recebidos,
      proventosPrevistos: previstos,
      yieldRecebido: r.valorAtual > 0 ? recebidos / r.valorAtual : null,
    };
  });

  const grupos = classes
    .map((c) => {
      const doGrupo = linhas
        .filter((l) => l.classe === c.classe)
        .sort((a, b) => b.valorInvestido - a.valorInvestido);
      return { classe: c.classe, linhas: doGrupo, subtotal: soma(doGrupo.map((l) => l.valorInvestido)), pctCarteira: c.pctAtual };
    })
    .filter((g) => g.linhas.length > 0);

  const acimaDoTeto = linhas.filter((l) => l.margemTeto > 0).sort((a, b) => b.margemTeto - a.margemTeto);
  const compras = linhas.filter((l) => l.qtdComprar > 0).sort((a, b) => b.vlrCompra - a.vlrCompra);
  const totalCompras = soma(compras.map((l) => l.vlrCompra));
  // Fração da carteira que precisaria mudar de classe para bater as metas: Σ|desvio| / 2
  const realocacao = soma(classes.map((c) => Math.abs(c.desvioPct))) / 2;
  const recebidos = somaProventos(proventos, (p) => p.status === "PAGO");
  const comCusto = comPosicao.filter((l) => l.custo !== undefined);

  const relatorio = {
    total,
    nAtivosCadastrados: ativos.length,
    nClassesComPosicao: classes.filter((c) => c.valorAtual > 0).length,
    somaMetas: somaMetasClasse(metasClasse),
    metasValidas: metasClasseValidas(metasClasse),
    classes,
    grupos,
    concentracao: concentracao(comPosicao.map((l) => l.valorInvestido)),
    maiores: [...comPosicao].sort((a, b) => b.valorInvestido - a.valorInvestido).slice(0, 10),
    acimaDoTeto,
    pesoAcimaDoTeto: soma(acimaDoTeto.map((l) => l.pctAtual)),
    semTeto: linhas.filter((l) => l.margemTeto === null).length,
    exposicaoDolar: soma(classes.filter((c) => CLASSES_DOLARIZADAS.includes(c.classe)).map((c) => c.pctAtual)),
    realocacao,
    proventos: {
      temDados: proventos.length > 0,
      recebidos,
      previstos: somaProventos(proventos, (p) => p.status === "PREVISTO"),
      yieldRecebido: total > 0 ? recebidos / total : null,
    },
    rentabilidade: rentabilidade(comCusto, comPosicao.length, classes, proventos),
    parametros: regras,
    // Alertas de desvio: classes fora da banda (nos dois sentidos) e ativos acima do limite, mesmo com as regras desligadas
    foraDaBanda: classes.filter((c) => Math.abs(c.desvioPct) > regras.bandaPp / 100),
    acimaDoLimite: linhas.filter((l) => l.acimaDoLimite),
    aporte: {
      valor: aporte,
      compras,
      totalCompras,
      sobra: aporte - totalCompras,
      excluidos: [...excluidos].sort(),
      regras,
    },
    historico,
  };
  return { ...relatorio, frases: frasesResumo(relatorio) };
}

/** Resultado não realizado sobre o preço médio, total e por classe; só ativos com preço médio. */
function rentabilidade(comCusto, nComPosicao, classes, proventos) {
  const somar = (lista) => {
    const custo = soma(lista.map((l) => l.custo));
    const valor = soma(lista.map((l) => l.valorInvestido));
    return { custo, valor, resultado: valor - custo, resultadoPct: custo > 0 ? valor / custo - 1 : null };
  };
  const codigos = new Set(comCusto.map((l) => l.codigo));
  const proventosComCusto = somaProventos(proventos, (p) => p.status === "PAGO" && codigos.has(p.codigo));
  const total = somar(comCusto);
  return {
    ...total,
    nComPrecoMedio: comCusto.length,
    nSemPrecoMedio: nComPosicao - comCusto.length,
    yieldOnCost: total.custo > 0 && proventos.length > 0 ? proventosComCusto / total.custo : null,
    porClasse: classes
      .map((c) => ({ classe: c.classe, ...somar(comCusto.filter((l) => l.classe === c.classe)) }))
      .filter((c) => c.custo > 0),
    linhas: [...comCusto].sort((a, b) => a.classe.localeCompare(b.classe) || a.codigo.localeCompare(b.codigo)),
  };
}

/** Resumo em frases curtas, gerado por regra a partir dos números (sem IA, sem opinião). */
export function frasesResumo(r) {
  if (r.total <= 0) return ["A carteira não tem valor investido: cadastre quantidades e cotações para gerar o relatório."];
  const frases = [];
  if (!r.metasValidas) {
    frases.push(`As metas por classe somam ${formatarPercentual(r.somaMetas / 100, 1)}, não 100%: os desvios abaixo ficam distorcidos.`);
  }
  const porDesvio = [...r.classes].sort((a, b) => a.desvioValor - b.desvioValor);
  const abaixo = porDesvio[0];
  const acima = porDesvio[porDesvio.length - 1];
  if (abaixo && abaixo.desvioValor < -0.5) {
    frases.push(`${abaixo.classe} é a classe mais abaixo da meta: faltam ${formatarMoeda(-abaixo.desvioValor)} (${formatarPontos(abaixo.desvioPct, 1)}).`);
  }
  if (acima && acima.desvioValor > 0.5) {
    frases.push(`${acima.classe} é a classe mais acima da meta: ${formatarMoeda(acima.desvioValor)} a mais (${formatarPontos(acima.desvioPct, 1)}).`);
  }
  const maior = r.maiores[0];
  if (maior) {
    frases.push(
      `A maior posição é ${maior.codigo}, com ${formatarPercentual(maior.pctAtual, 1)} da carteira; os 10 maiores ativos somam ${formatarPercentual(r.concentracao.top10, 1)}.`
    );
  }
  frases.push(
    r.acimaDoTeto.length > 0
      ? `${r.acimaDoTeto.length} ${r.acimaDoTeto.length === 1 ? "ativo está" : "ativos estão"} acima do preço-teto, somando ${formatarPercentual(r.pesoAcimaDoTeto, 1)} da carteira.`
      : "Nenhum ativo está acima do preço-teto."
  );
  if (r.foraDaBanda?.length > 0) {
    frases.push(
      `Fora da banda de ±${formatarNumero(r.parametros.bandaPp, 1)} p.p.: ${r.foraDaBanda.map((c) => `${c.classe} (${formatarPontos(c.desvioPct, 1)})`).join(", ")}.`
    );
  }
  if (r.acimaDoLimite?.length > 0) {
    frases.push(
      `${r.acimaDoLimite.map((l) => l.codigo).join(", ")} ${r.acimaDoLimite.length === 1 ? "passa" : "passam"} do limite de ${formatarNumero(r.parametros.limiteAtivoPct, 0)}% por ativo.`
    );
  }
  const rent = r.rentabilidade;
  if (rent && rent.nComPrecoMedio > 0) {
    frases.push(
      `Nos ${rent.nComPrecoMedio} ativos com preço médio, o resultado não realizado é ${formatarMoeda(rent.resultado)} (${formatarPercentual(rent.resultadoPct, 1)} sobre o custo).`
    );
  }
  frases.push(
    `Para chegar exatamente às metas por classe, seria preciso realocar ${formatarPercentual(r.realocacao, 1)} da carteira (${formatarMoeda(r.realocacao * r.total)}).`
  );
  return frases;
}

/* ---------- CSV (Excel pt-BR: separador ";" e vírgula decimal) ---------- */

/** Número em precisão cheia, sem separador de milhar e sem notação científica. */
export function numeroCsv(valor) {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "";
  // 15 dígitos significativos tiram o ruído de ponto flutuante (9,999999999999998 → 10) sem cortar 8 casas de cripto
  const limpo = Number(valor.toPrecision(15));
  const texto = Math.abs(limpo) < 1e-6 && limpo !== 0 ? limpo.toFixed(12).replace(/0+$/, "") : String(limpo);
  return texto.replace(".", ",");
}

/** Texto escapado; prefixa "'" no que o Excel leria como fórmula (=, +, -, @). */
export function textoCsv(valor) {
  let texto = String(valor ?? "");
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[;"\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

function montarCsv(colunas, linhas) {
  const cabecalho = colunas.map((c) => textoCsv(c.titulo)).join(";");
  const corpo = linhas.map((l) =>
    colunas.map((c) => (c.num ? numeroCsv(c.valor(l)) : textoCsv(c.valor(l)))).join(";")
  );
  return [cabecalho, ...corpo].join("\r\n");
}

const pct = (v) => (v === null || v === undefined ? null : v * 100);

export const COLUNAS_POSICAO = [
  { titulo: "Código", valor: (l) => l.codigo },
  { titulo: "Classe", valor: (l) => l.classe },
  { titulo: "Quantidade", valor: (l) => l.quantidade, num: true },
  { titulo: "Cotação (R$)", valor: (l) => l.cotacao, num: true },
  { titulo: "Valor (R$)", valor: (l) => l.valorInvestido, num: true },
  { titulo: "% na classe", valor: (l) => pct(l.pctClasse), num: true },
  { titulo: "% na carteira", valor: (l) => pct(l.pctAtual), num: true },
  { titulo: "% meta na carteira", valor: (l) => pct(l.pctMeta), num: true },
  { titulo: "Desvio (p.p.)", valor: (l) => pct(l.pctDiferenca), num: true },
  { titulo: "Nota", valor: (l) => l.nota, num: true },
  { titulo: "Preço-teto (R$)", valor: (l) => l.precoTeto, num: true },
  { titulo: "Margem até o teto (%)", valor: (l) => pct(l.margemTeto), num: true },
  { titulo: "Fonte da cotação", valor: (l) => l.fonte },
  { titulo: "Preço médio (R$)", valor: (l) => l.precoMedio ?? null, num: true },
  { titulo: "Custo (R$)", valor: (l) => l.custo ?? null, num: true },
  { titulo: "Resultado não realizado (R$)", valor: (l) => l.resultado ?? null, num: true },
];

export function csvPosicao(relatorio) {
  return montarCsv(COLUNAS_POSICAO, relatorio.grupos.flatMap((g) => g.linhas));
}

export function csvHistorico(historico) {
  return montarCsv(
    [
      { titulo: "Data (UTC)", valor: (h) => h.data },
      { titulo: "Tipo", valor: (h) => h.tipo },
      { titulo: "Código", valor: (h) => h.codigo },
      { titulo: "Classe", valor: (h) => h.classe },
      { titulo: "Quantidade", valor: (h) => h.quantidade, num: true },
      { titulo: "Cotação (R$)", valor: (h) => h.cotacao, num: true },
      { titulo: "Valor (R$)", valor: (h) => h.valor, num: true },
    ],
    historico
  );
}
