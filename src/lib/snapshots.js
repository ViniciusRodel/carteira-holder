/**
 * lib/snapshots.js
 * Foto diária do patrimônio: { data: "AAAA-MM-DD", em: ISO, total, porClasse, aportes }.
 * `aportes` é acumulado foto a foto (anterior + compras − vendas registradas desde ela), e não recalculado
 * do histórico inteiro, porque o histórico guarda só as últimas 500 operações.
 * A primeira foto conta o patrimônio inteiro como aporte; daí em diante, valorização = total − aportes.
 */

// shortcut: guarda as últimas ~3 anos de fotos diárias; agregar por mês se o histórico precisar ir além
export const MAX_SNAPSHOTS = 1100;

/** Data local (não UTC): a foto das 22h de 1º/12 no Brasil é do dia 1º. */
export function dataLocal(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Compras − vendas registradas no intervalo (desde, ate]. */
export function fluxoLiquido(historico, desdeIso, ateIso) {
  return historico
    .filter((h) => h.data > desdeIso && h.data <= ateIso)
    .reduce((acc, h) => acc + (h.tipo === "venda" ? -1 : 1) * (h.valor || 0), 0);
}

/** Devolve a lista nova com a foto de hoje (substitui a de hoje, se já houver). */
export function registrarSnapshot(snapshots, { agora, total, porClasse, historico }) {
  if (!(total > 0)) return snapshots;
  const data = dataLocal(agora);
  const em = agora.toISOString();
  const anteriores = snapshots.at(-1)?.data === data ? snapshots.slice(0, -1) : snapshots;
  const base = anteriores.at(-1);
  const aportes = base ? base.aportes + fluxoLiquido(historico, base.em, em) : total;
  const hoje = snapshots.at(-1);
  // Nada mudou desde a foto de hoje: devolve a mesma lista (não regrava na nuvem a cada visita)
  if (hoje?.data === data && hoje.total === total && hoje.aportes === aportes) return snapshots;
  return [...anteriores, { data, em, total, porClasse, aportes }].slice(-MAX_SNAPSHOTS);
}

/** Resumo da evolução desde a primeira foto. null com menos de duas fotos. */
export function resumoEvolucao(snapshots) {
  if (snapshots.length < 2) return null;
  const primeiro = snapshots[0];
  const ultimo = snapshots.at(-1);
  const valorizacao = ultimo.total - ultimo.aportes;
  return {
    desde: primeiro.data,
    ate: ultimo.data,
    patrimonioInicial: primeiro.total,
    patrimonio: ultimo.total,
    aportesNoPeriodo: ultimo.aportes - primeiro.aportes,
    valorizacao,
    // Retorno simples sobre o capital (inicial + aportes): não pondera o tempo de cada aporte
    valorizacaoPct: ultimo.aportes > 0 ? valorizacao / ultimo.aportes : null,
  };
}
