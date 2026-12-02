/**
 * lib/rendaFixa.js
 * Renda Fixa: valor bruto na curva (CDI, prefixado, IPCA+), exposição ao FGC por emissor e escada de vencimentos.
 * Séries do Banco Central (SGS) já convertidas: [{ data: "AAAA-MM-DD", valor: número em % }], em ordem crescente.
 *
 * Campos opcionais do ativo de Renda Fixa: indexador ("CDI" | "PRE" | "IPCA"), taxa, dataAplicacao,
 * valorAplicado, vencimento ("AAAA-MM-DD"), emissor, fgc (true/false sobrepõe a detecção pelo código).
 */

// Rótulos curtos (cabem no select da tabela); a taxa é "% do CDI" para CDI e "% a.a." para pré e IPCA+
export const INDEXADORES = { CDI: "CDI", PRE: "Pré", IPCA: "IPCA+" };

// FGC: R$ 250 mil por CPF por instituição (conglomerado) e R$ 1 milhão a cada 4 anos (regulamento vigente em 2026-12)
export const FGC_LIMITE_INSTITUICAO = 250000;
export const FGC_LIMITE_GLOBAL = 1000000;
// Tesouro, LIG, CRI, CRA, debêntures e fundos não têm FGC
const REGEX_COBERTO_FGC = /^(CDB|RDB|LCI|LCA|LC)\b/i;
const PALAVRAS_FIM_EMISSOR = /^(LIQUIDEZ|GIRO|DI[AÁ]RI[OA]|P[OÓ]S|PR[EÉ]|IPCA|CDI|SELIC)$/i;

const DIAS_UTEIS_ANO = 252;

/** Converte a resposta da API SGS ("dd/mm/aaaa", valor em texto com ponto) para datas ISO e números. */
export function converterSerieBcb(json) {
  return (Array.isArray(json) ? json : [])
    .map((p) => {
      const [d, m, a] = String(p.data).split("/");
      return { data: `${a}-${m}-${d}`, valor: parseFloat(p.valor) };
    })
    .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.data) && Number.isFinite(p.valor));
}

export function temCurva(ativo) {
  return Boolean(INDEXADORES[ativo.indexador] && ativo.dataAplicacao && ativo.valorAplicado > 0 && ativo.taxa >= 0);
}

/** Fator do CDI desde a data (inclusive): Π(1 + CDIdia × pct). pctCdi = 110 para 110% do CDI. */
export function fatorCdi(cdi, desde, pctCdi = 100) {
  return cdi.filter((p) => p.data >= desde).reduce((f, p) => f * (1 + (p.valor / 100) * (pctCdi / 100)), 1);
}

/** Dias úteis desde a data (inclusive) = dias com CDI publicado. */
export function diasUteis(cdi, desde) {
  return cdi.filter((p) => p.data >= desde).length;
}

/**
 * Fator do IPCA: meses inteiros depois do mês da aplicação, com o IPCA já divulgado.
 * shortcut: sem pró-rata do mês corrente nem VNA do Tesouro; trocar se a diferença incomodar
 */
export function fatorIpca(ipca, desde) {
  const mesAplicacao = desde.slice(0, 7);
  return ipca.filter((p) => p.data.slice(0, 7) > mesAplicacao).reduce((f, p) => f * (1 + p.valor / 100), 1);
}

/** Valor bruto na curva (sem IR, sem marcação a mercado). null se faltar dado. */
export function valorNaCurva(ativo, { cdi = [], ipca = [] }) {
  if (!temCurva(ativo)) return null;
  const desde = ativo.dataAplicacao;
  const pre = () => Math.pow(1 + ativo.taxa / 100, diasUteis(cdi, desde) / DIAS_UTEIS_ANO);
  if (ativo.indexador === "CDI") return ativo.valorAplicado * fatorCdi(cdi, desde, ativo.taxa);
  if (ativo.indexador === "PRE") return ativo.valorAplicado * pre();
  return ativo.valorAplicado * fatorIpca(ipca, desde) * pre();
}

/** "CDB BANCO C 119% CDI 2027" → "BANCO C". Só uma sugestão: o usuário confirma no campo emissor. */
export function sugerirEmissor(codigo) {
  const partes = String(codigo).trim().split(/\s+/);
  if (!REGEX_COBERTO_FGC.test(partes[0] ?? "")) return "";
  const nome = [];
  for (const p of partes.slice(1)) {
    if (/\d|%/.test(p) || PALAVRAS_FIM_EMISSOR.test(p)) break;
    nome.push(p);
  }
  return nome.join(" ").toUpperCase();
}

export function cobertoPeloFgc(ativo) {
  return typeof ativo.fgc === "boolean" ? ativo.fgc : REGEX_COBERTO_FGC.test(String(ativo.codigo).trim());
}

const valorDe = (a) => (a.cotacao || 0) * (a.quantidade || 0);

/** Soma por emissor do que tem FGC, do maior para o menor, marcando quem passa do limite por instituição. */
export function exposicaoFgc(ativos) {
  const porEmissor = new Map();
  for (const a of ativos) {
    if (a.classe !== "Renda Fixa" || !cobertoPeloFgc(a) || valorDe(a) <= 0) continue;
    const emissor = (a.emissor || sugerirEmissor(a.codigo) || "Sem emissor").toUpperCase();
    const item = porEmissor.get(emissor) ?? { emissor, valor: 0, ativos: [] };
    item.valor += valorDe(a);
    item.ativos.push(a.codigo);
    porEmissor.set(emissor, item);
  }
  return [...porEmissor.values()]
    .map((e) => ({ ...e, excedente: Math.max(0, e.valor - FGC_LIMITE_INSTITUICAO) }))
    .sort((a, b) => b.valor - a.valor);
}

/** Valor de Renda Fixa por ano de vencimento; sem vencimento informado fica em "Sem vencimento" (liquidez diária etc.). */
export function escadaVencimentos(ativos) {
  const porAno = new Map();
  for (const a of ativos) {
    if (a.classe !== "Renda Fixa" || valorDe(a) <= 0) continue;
    const ano = a.vencimento ? a.vencimento.slice(0, 4) : "Sem vencimento";
    porAno.set(ano, (porAno.get(ano) ?? 0) + valorDe(a));
  }
  return [...porAno.entries()]
    .map(([ano, valor]) => ({ ano, valor }))
    .sort((a, b) => (a.ano === "Sem vencimento" ? 1 : b.ano === "Sem vencimento" ? -1 : a.ano.localeCompare(b.ano)));
}
