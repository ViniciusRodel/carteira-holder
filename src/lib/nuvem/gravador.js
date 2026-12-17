/**
 * lib/nuvem/gravador.js
 *
 * Fila de gravação para a nuvem, independente de backend: recebe a função
 * `escrever(docId, valor)` e garante
 *  - uma escrita por vez por documento (nunca duas em paralelo no mesmo doc);
 *  - rajadas agrupadas (ex: digitar o aporte) numa única escrita com o valor final;
 *  - status `{ salvando, erro }` para a interface.
 */

export const ESPERA_AGRUPAR_MS = 600;
export const ESPERA_RETENTATIVA_MS = 10_000;

/**
 * @param {(docId: string, valor: unknown) => Promise<void>} escrever
 * @param {{ aoMudarStatus?: (s: {salvando: boolean, erro: string|null}) => void, esperaMs?: number,
 *           esperaRetentativaMs?: number }} [opcoes]
 * @returns {{ gravar: (docId: string, valor: unknown) => void, temPendente: (docId: string) => boolean,
 *            descarregar: () => Promise<void> }}
 */
export function criarGravador(
  escrever,
  { aoMudarStatus = () => {}, esperaMs = ESPERA_AGRUPAR_MS, esperaRetentativaMs = ESPERA_RETENTATIVA_MS } = {}
) {
  const pendentes = new Map(); // docId -> último valor ainda não enviado
  const emVoo = new Set();
  const timers = new Map();
  const execucoes = new Map(); // docId -> promessa do laço de escrita em andamento
  let erro = null;

  const notificar = () => aoMudarStatus({ salvando: emVoo.size > 0 || pendentes.size > 0, erro });

  function esvaziar(docId) {
    if (emVoo.has(docId)) return execucoes.get(docId); // o laço em andamento pega o valor mais novo
    emVoo.add(docId);
    const execucao = laco(docId);
    execucoes.set(docId, execucao);
    return execucao;
  }

  async function laco(docId) {
    try {
      while (pendentes.has(docId)) {
        const valor = pendentes.get(docId);
        pendentes.delete(docId);
        notificar();
        try {
          await escrever(docId, valor);
          erro = null;
        } catch (e) {
          if (e?.permanente) {
            erro = `Não foi possível salvar "${docId}" na nuvem: ${e.message}.`;
            continue;
          }
          erro = `Não foi possível salvar "${docId}" na nuvem (${e?.message ?? e?.code ?? "erro"}). Tentando de novo…`;
          // Recoloca na fila (se nada mais novo chegou) e tenta de novo mais tarde.
          if (!pendentes.has(docId)) pendentes.set(docId, valor);
          clearTimeout(timers.get(docId));
          timers.set(docId, setTimeout(() => esvaziar(docId), esperaRetentativaMs));
          break;
        }
      }
    } finally {
      emVoo.delete(docId);
      execucoes.delete(docId);
      notificar();
    }
  }

  function gravar(docId, valor) {
    pendentes.set(docId, valor);
    clearTimeout(timers.get(docId));
    timers.set(docId, setTimeout(() => esvaziar(docId), esperaMs));
    notificar();
  }

  /** Há escrita local deste doc ainda não confirmada? (a remota não deve sobrescrevê-la) */
  const temPendente = (docId) => pendentes.has(docId) || emVoo.has(docId);

  /**
   * Envia já o que está esperando o agrupamento e aguarda tudo terminar (ex: antes do logout).
   * @returns {Promise<boolean>} true se tudo foi salvo; false se algo falhou e segue na fila
   */
  async function descarregar() {
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    await Promise.all([...new Set([...pendentes.keys(), ...emVoo])].map(esvaziar));
    return pendentes.size === 0 && emVoo.size === 0;
  }

  return { gravar, temPendente, descarregar };
}
