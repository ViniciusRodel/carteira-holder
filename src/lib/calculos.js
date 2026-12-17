/**
 * lib/calculos.js
 *
 * Núcleo de cálculo da Carteira Holder — portado 1:1 da lógica da planilha Excel.
 * Mantém-se livre de qualquer dependência de UI: recebe dados puros, devolve dados puros.
 *
 * Conceitos:
 *  - Ativo: { codigo, classe, nota, precoTeto, cotacao, quantidade }
 *  - Classe: agrupamento (Ações, FIIs, Renda Fixa, ETFs Brasil, ETFs USA, Criptomoedas)
 *  - Nota: peso relativo do ativo DENTRO da sua classe (não precisa somar 100, é só proporção)
 *  - Meta de classe: % objetivo de cada classe na carteira total (deve somar 100%)
 */

/**
 * Valor investido em um ativo = cotação atual x quantidade possuída.
 */
export function valorInvestido(ativo) {
  return (ativo.cotacao || 0) * (ativo.quantidade || 0);
}

/**
 * Valor total investido em todos os ativos.
 */
export function valorTotalInvestido(ativos) {
  return ativos.reduce((acc, a) => acc + valorInvestido(a), 0);
}

/**
 * Valor atualmente investido em uma classe específica.
 */
export function valorInvestidoPorClasse(ativos, classe) {
  return ativos
    .filter((a) => a.classe === classe)
    .reduce((acc, a) => acc + valorInvestido(a), 0);
}

/**
 * % atual de uma classe sobre o total da carteira.
 */
export function percentualAtualClasse(ativos, classe) {
  const total = valorTotalInvestido(ativos);
  if (total === 0) return 0;
  return valorInvestidoPorClasse(ativos, classe) / total;
}

/**
 * % atual de um ativo dentro da SUA classe (não da carteira toda).
 */
export function percentualAtivoNaClasse(ativos, ativo) {
  const totalClasse = valorInvestidoPorClasse(ativos, ativo.classe);
  if (totalClasse === 0) return 0;
  return valorInvestido(ativo) / totalClasse;
}

/**
 * % atual de um ativo sobre o total da carteira.
 */
export function percentualAtivoNaCarteira(ativos, ativo) {
  const total = valorTotalInvestido(ativos);
  if (total === 0) return 0;
  return valorInvestido(ativo) / total;
}

/**
 * % da classe que um ativo representa, baseado na NOTA (meta), não no valor atual.
 * % da classe (meta) = nota do ativo / soma das notas de todos os ativos da mesma classe.
 */
export function percentualMetaAtivoNaClasse(ativos, ativo) {
  const somaNotas = ativos
    .filter((a) => a.classe === ativo.classe)
    .reduce((acc, a) => acc + (a.nota || 0), 0);
  if (somaNotas === 0) return 0;
  return (ativo.nota || 0) / somaNotas;
}

/**
 * % objetivo (meta) de um ativo sobre a carteira total =
 *   % do ativo dentro da classe (meta) x % meta da classe na carteira.
 */
export function percentualMetaAtivoNaCarteira(ativos, ativo, metasClasse) {
  const pctClasse = percentualMetaAtivoNaClasse(ativos, ativo);
  const metaClasse = (metasClasse[ativo.classe] || 0) / 100;
  return pctClasse * metaClasse;
}

/**
 * Soma de todas as metas de classe — deve fechar em 100% (1.0).
 */
export function somaMetasClasse(metasClasse) {
  return Object.values(metasClasse).reduce((acc, v) => acc + v, 0);
}

/**
 * Déficit em R$ de um ativo: quanto falta investir nele para ele atingir
 * sua meta de % na carteira, considerando o valor total ATUAL (antes do aporte).
 * Negativo ou zero significa que o ativo já está na meta ou acima dela.
 */
export function deficitAtivo(ativos, ativo, metasClasse) {
  const total = valorTotalInvestido(ativos);
  const metaValor = percentualMetaAtivoNaCarteira(ativos, ativo, metasClasse) * total;
  const valorAtual = valorInvestido(ativo);
  return Math.max(metaValor - valorAtual, 0);
}

/**
 * Casas decimais permitidas na quantidade de um ativo: cripto é fracionada (8 casas, como nas
 * corretoras); o resto (ações, FIIs, ETFs, renda fixa) negocia em unidades inteiras.
 */
export function casasQuantidade(classe) {
  return classe === "Criptomoedas" ? 8 : 0;
}

/**
 * Calcula a tabela de rebalanceamento completa: para cada ativo incluído no cálculo,
 * distribui o valor do aporte proporcionalmente ao déficit de cada um.
 *
 * @param {Array} ativos - lista de ativos
 * @param {Object} metasClasse - { "Ações": 30, "FIIs": 29, ... } em pontos percentuais (0-100)
 * @param {number} valorAporte - valor em R$ a ser distribuído
 * @param {Set<string>} codigosExcluidos - códigos de ativos a EXCLUIR do cálculo
 * @returns {Array} linhas com todos os campos calculados, prontos para a tela de Rebalanceamento
 */
/** Regras opcionais do rebalanceamento: desligadas por padrão, para não mudar o comportamento sem aviso. */
export const PARAMETROS_PADRAO = { usarBanda: false, bandaPp: 5, limiteAtivoPct: 0 };

/**
 * Classes que precisam de aporte com prioridade: abaixo da meta por mais que a banda (em p.p.).
 * Vazio = nenhuma fora da banda, e o aporte segue a regra normal (proporcional ao déficit).
 */
export function classesAbaixoDaBanda(ativos, metasClasse, bandaPp) {
  return resumoPorClasse(ativos, metasClasse)
    .filter((c) => c.pctMeta - c.pctAtual > bandaPp / 100)
    .map((c) => c.classe);
}

export function calcularRebalanceamento(ativos, metasClasse, valorAporte, codigosExcluidos = new Set(), parametros = PARAMETROS_PADRAO) {
  const total = valorTotalInvestido(ativos);
  const { usarBanda, bandaPp, limiteAtivoPct } = { ...PARAMETROS_PADRAO, ...parametros };
  const prioridade = usarBanda ? new Set(classesAbaixoDaBanda(ativos, metasClasse, bandaPp)) : new Set();
  // Limite por ativo sobre a carteira depois do aporte: o que passaria dele não é sugerido
  const tetoValor = limiteAtivoPct > 0 ? (limiteAtivoPct / 100) * (total + valorAporte) : Infinity;

  const linhas = ativos.map((ativo) => {
    const incluido = !codigosExcluidos.has(ativo.codigo);
    const valorInv = valorInvestido(ativo);
    const pctAtual = total > 0 ? valorInv / total : 0;
    const pctMeta = percentualMetaAtivoNaCarteira(ativos, ativo, metasClasse);
    const pctDiferenca = pctAtual - pctMeta;
    const foraDaPrioridade = prioridade.size > 0 && !prioridade.has(ativo.classe);
    const folgaLimite = Math.max(0, tetoValor - valorInv);
    const deficit = incluido && !foraDaPrioridade ? Math.min(deficitAtivo(ativos, ativo, metasClasse), folgaLimite) : 0;

    return {
      ...ativo,
      valorInvestido: valorInv,
      pctAtual,
      pctMeta,
      pctDiferenca,
      incluido,
      deficit,
      folgaLimite,
      acimaDoLimite: limiteAtivoPct > 0 && total > 0 && valorInv / total > limiteAtivoPct / 100,
    };
  });

  const somaDeficits = linhas.reduce((acc, l) => acc + l.deficit, 0);

  return linhas.map((linha) => {
    const proporcional = somaDeficits > 0 ? (valorAporte * linha.deficit) / somaDeficits : 0;
    const valorAportar = Math.min(proporcional, linha.folgaLimite);
    const casas = casasQuantidade(linha.classe);
    const qtdComprar =
      linha.cotacao > 0 ? Math.floor((valorAportar / linha.cotacao) * 10 ** casas) / 10 ** casas : 0;
    const vlrCompra = qtdComprar * linha.cotacao;
    return { ...linha, valorAportar, qtdComprar, vlrCompra };
  });
}

/**
 * Resumo por classe para o Dashboard: valor atual, % atual, % meta, % de atingimento.
 */
export function resumoPorClasse(ativos, metasClasse) {
  const classes = Object.keys(metasClasse);
  const total = valorTotalInvestido(ativos);

  return classes.map((classe) => {
    const valorAtual = valorInvestidoPorClasse(ativos, classe);
    const pctAtual = total > 0 ? valorAtual / total : 0;
    const pctMeta = (metasClasse[classe] || 0) / 100;
    const atingimento = pctMeta > 0 ? pctAtual / pctMeta : 0;

    return {
      classe,
      valorAtual,
      pctAtual,
      pctMeta,
      atingimento,
    };
  });
}

/**
 * Tabela "Meta - Ativos": % da classe e % da carteira (meta) para cada ativo.
 */
export function tabelaMetaAtivos(ativos, metasClasse) {
  return ativos.map((ativo) => ({
    ...ativo,
    pctClasse: percentualMetaAtivoNaClasse(ativos, ativo),
    pctMetaClasse: (metasClasse[ativo.classe] || 0) / 100,
    pctCarteira: percentualMetaAtivoNaCarteira(ativos, ativo, metasClasse),
  }));
}

/**
 * Tabela "Posição Atual": valor investido e % atual (classe e carteira) para cada ativo.
 */
export function tabelaPosicaoAtual(ativos) {
  return ativos.map((ativo) => ({
    ...ativo,
    valorInvestido: valorInvestido(ativo),
    pctAtualClasse: percentualAtivoNaClasse(ativos, ativo),
    pctAtualCarteira: percentualAtivoNaCarteira(ativos, ativo),
  }));
}

/**
 * Validação simples: a soma das metas de classe fecha em 100%?
 */
export function metasClasseValidas(metasClasse) {
  const soma = somaMetasClasse(metasClasse);
  return Math.abs(soma - 100) < 0.05;
}

/**
 * Projeção de patrimônio com juros compostos, mês a mês.
 * A taxa anual é efetiva (convenção brasileira): 12% a.a. ≈ 0,9489% a.m.
 * Aportes entram no fim de cada mês. O loop mensal (em vez da fórmula fechada)
 * funciona com taxa 0% e já entrega a série anual do gráfico.
 *
 * @param {number} valorInicial  R$ no mês 0
 * @param {number} taxaAnualPct  ex.: 12 para 12% a.a.
 * @param {number} aporteMensal  R$ por mês
 * @param {number} anos
 * @returns {{ ano: number, patrimonio: number, totalAportado: number, juros: number }[]}
 */
export function projetarPatrimonio(valorInicial, taxaAnualPct, aporteMensal, anos) {
  const taxaMensal = Math.pow(1 + taxaAnualPct / 100, 1 / 12) - 1;
  const serie = [];
  let patrimonio = valorInicial;
  for (let mes = 1; mes <= anos * 12; mes++) {
    patrimonio = patrimonio * (1 + taxaMensal) + aporteMensal;
    if (mes % 12 === 0) {
      const totalAportado = valorInicial + aporteMensal * mes;
      serie.push({ ano: mes / 12, patrimonio, totalAportado, juros: patrimonio - totalAportado });
    }
  }
  return serie;
}

/**
 * Preço médio depois de uma compra (média ponderada pela quantidade). Venda não muda o PM.
 * Sem PM conhecido e com posição anterior, o novo PM também é desconhecido (null): não inventa custo.
 */
export function precoMedioAposCompra(qtdAntes, pmAntes, qtdCompra, preco) {
  if (!(qtdAntes > 0)) return preco;
  if (!(pmAntes > 0)) return null;
  return (qtdAntes * pmAntes + qtdCompra * preco) / (qtdAntes + qtdCompra);
}

/** Custo e resultado não realizado de um ativo; null quando não há preço médio. */
export function resultadoAtivo(ativo) {
  if (!(ativo.precoMedio > 0) || !(ativo.quantidade > 0)) return null;
  const custo = ativo.precoMedio * ativo.quantidade;
  const resultado = valorInvestido(ativo) - custo;
  return { custo, resultado, resultadoPct: resultado / custo };
}
