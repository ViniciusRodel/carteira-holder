/**
 * lib/bcb.js
 * APIs abertas do Banco Central (sem token, com CORS). Verificadas em 2026-12-02.
 * SGS 12 = CDI diário (% a.d.); SGS 433 = IPCA mensal (%); Olinda Expectativas = boletim Focus.
 */
import { converterSerieBcb } from "./rendaFixa";

export const SERIE_CDI = 12;
export const SERIE_IPCA = 433;
const ANOS_POR_CONSULTA = 10; // a SGS recusa janelas maiores que 10 anos

const paraBcb = (iso) => iso.split("-").reverse().join("/");
const hojeIso = () => new Date().toISOString().slice(0, 10);

/** Série SGS de `desde` (AAAA-MM-DD) até hoje, em janelas de até 10 anos. */
export async function buscarSerieBcb(codigo, desde, ate = hojeIso()) {
  const pontos = [];
  let inicio = desde;
  while (inicio <= ate) {
    const limite = `${Number(inicio.slice(0, 4)) + ANOS_POR_CONSULTA - 1}${inicio.slice(4)}`;
    const fim = limite < ate ? limite : ate;
    const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json&dataInicial=${paraBcb(inicio)}&dataFinal=${paraBcb(fim)}`;
    const resp = await fetch(url);
    // 404 = janela sem nenhum dado (ex.: aplicação feita hoje); não é erro
    if (resp.status === 404) break;
    if (!resp.ok) throw new Error(`Banco Central HTTP ${resp.status}`);
    pontos.push(...converterSerieBcb(await resp.json()));
    const proximo = new Date(`${fim}T12:00:00Z`);
    proximo.setUTCDate(proximo.getUTCDate() + 1);
    inicio = proximo.toISOString().slice(0, 10);
  }
  return pontos;
}

/**
 * Mediana do Focus para o IPCA do ano mais distante publicado no último boletim (expectativa de longo prazo).
 * @returns {Promise<{ ano: string, mediana: number, data: string }>}
 */
export async function buscarFocusIpca() {
  const url =
    "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais" +
    "?$filter=Indicador%20eq%20'IPCA'&$orderby=Data%20desc&$top=20&$format=json";
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Banco Central HTTP ${resp.status}`);
  const lista = (await resp.json()).value ?? [];
  const ultimo = lista.filter((e) => e.Data === lista[0]?.Data && Number.isFinite(e.Mediana) && (e.baseCalculo ?? 0) === 0);
  const longe = ultimo.sort((a, b) => String(b.DataReferencia).localeCompare(String(a.DataReferencia)))[0];
  if (!longe) throw new Error("Focus sem expectativa de IPCA");
  return { ano: String(longe.DataReferencia), mediana: longe.Mediana, data: longe.Data };
}
