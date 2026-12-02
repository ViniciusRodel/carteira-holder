/**
 * lib/storage.js
 *
 * Camada de persistência. Hoje usa localStorage (funciona tanto na versão
 * desktop/Tauri quanto numa versão web futura). Centralizar aqui significa
 * que, ao migrar para um backend com banco de dados, só este arquivo muda —
 * nenhum componente de tela precisa ser tocado.
 */

const KEYS = {
  ATIVOS: "carteira:ativos",
  METAS_CLASSE: "carteira:metasClasse",
  APORTE: "carteira:aporte",
  EXCLUIDOS: "carteira:excluidos",
  BRAPI_TOKEN: "carteira:brapiToken",
  HISTORICO: "carteira:historico",
  PROVENTOS: "carteira:proventos",
  PARAMETROS: "carteira:parametros",
  SNAPSHOTS: "carteira:snapshots",
  INDICES: "carteira:indices", // CDI/IPCA do Banco Central: cache por aparelho, não vai para a nuvem
};

const CACHE_PROVENTOS_VAZIO = { buscadoEm: null, porAtivo: {} };

/* ---------- Modo nuvem (Supabase, ver lib/nuvem/) ----------
 * Quando ativado por `usarNuvem` (após o login), as chaves abaixo são lidas de
 * uma cópia em memória (carregada do banco antes de montar o CarteiraContext)
 * e cada gravação vai para o banco em segundo plano. Token e cache de
 * proventos continuam no localStorage de cada aparelho: token não vai para o
 * banco, e o cache é descartável. */
const DOC_POR_CHAVE = {
  [KEYS.ATIVOS]: "ativos",
  [KEYS.METAS_CLASSE]: "metasClasse",
  [KEYS.APORTE]: "aporte",
  [KEYS.EXCLUIDOS]: "excluidos",
  [KEYS.HISTORICO]: "historico",
  [KEYS.PARAMETROS]: "parametros",
  [KEYS.SNAPSHOTS]: "snapshots",
};

let nuvem = null; // { memoria: Map<docId, json>, marcas: Map<docId, n>, gravar, temPendente, descarregar }
let statusNuvem = { modo: "local", salvando: false, erro: null };
const ouvintesStatus = new Set();
const ouvintesRemotos = new Set();

function definirStatus(parcial) {
  statusNuvem = { ...statusNuvem, ...parcial };
  ouvintesStatus.forEach((fn) => fn());
}

/**
 * Liga o modo nuvem. `dados` são os valores já lidos do banco (por id de doc);
 * `criarGravador(aoMudarStatus)` devolve `{ gravar, temPendente, descarregar? }`.
 * Retorna o identificador desta conexão, para `desligarNuvem(conexao)`.
 */
export function usarNuvem({ dados, criarGravador }) {
  const memoria = new Map(Object.entries(dados).map(([id, v]) => [id, JSON.stringify(v)]));
  const { gravar, temPendente, descarregar = async () => true } = criarGravador((s) => definirStatus(s));
  nuvem = { memoria, marcas: new Map(), gravar, temPendente, descarregar };
  definirStatus({ modo: "nuvem", salvando: false, erro: null });
  return nuvem;
}

/**
 * Envia gravações pendentes e aguarda (chamado antes do logout).
 * @returns {Promise<boolean>} false se algo não pôde ser salvo
 */
export async function descarregarNuvem() {
  return nuvem ? nuvem.descarregar() : true;
}

/**
 * Contador de alterações locais por doc. O Realtime anota o valor antes de
 * reler o banco e descarta a leitura se ele mudou no meio (a leitura pode ser
 * mais velha que a alteração local já confirmada).
 */
export function marcaLocal(docId) {
  return nuvem?.marcas.get(docId) ?? 0;
}

/**
 * Lê do localStorage deste aparelho os pedaços da carteira que existem, por id
 * de doc — usado para migrar a carteira local para a nuvem no primeiro login.
 */
export function lerDadosLocais() {
  const dados = {};
  Object.entries(DOC_POR_CHAVE).forEach(([chave, docId]) => {
    try {
      const raw = localStorage.getItem(chave);
      if (raw !== null) dados[docId] = JSON.parse(raw);
    } catch {
      /* chave corrompida ou storage indisponível: ignora */
    }
  });
  return dados;
}

/**
 * Aplica um valor que mudou no banco (outro aparelho/aba). Avisa quem assina
 * `persistencia.assinarRemoto` para recarregar aquele pedaço do estado.
 * Ignorado se há escrita local pendente do mesmo doc (a local é mais nova).
 */
export function aplicarRemoto(docId, valor) {
  if (!nuvem || nuvem.temPendente(docId)) return;
  const raw = JSON.stringify(valor);
  if (nuvem.memoria.get(docId) === raw) return;
  nuvem.memoria.set(docId, raw);
  ouvintesRemotos.forEach((fn) => fn(docId));
}

export function avisarErroNuvem(erro) {
  definirStatus({ erro });
}

/**
 * Volta ao modo local. Com `conexao`, só desliga se ela ainda for a ativa (uma
 * conexão antiga encerrando não derruba a nova — ex: StrictMode, relogin).
 */
export function desligarNuvem(conexao) {
  if (conexao && nuvem !== conexao) return;
  nuvem = null;
  definirStatus({ modo: "local", salvando: false, erro: null });
}

export const persistencia = {
  status: () => statusNuvem,
  assinar(fn) {
    ouvintesStatus.add(fn);
    return () => ouvintesStatus.delete(fn);
  },
  /** fn(docId) quando um doc muda remotamente: "ativos" | "metasClasse" | "aporte" | "excluidos" | "historico" | "parametros" | "snapshots" */
  assinarRemoto(fn) {
    ouvintesRemotos.add(fn);
    return () => ouvintesRemotos.delete(fn);
  },
};

function safeGet(key, fallback) {
  const docId = DOC_POR_CHAVE[key];
  if (nuvem && docId) {
    const raw = nuvem.memoria.get(docId);
    if (raw !== undefined) return JSON.parse(raw);
    // Doc ausente no banco: registra o padrão como "já salvo" para a carteira de
    // exemplo nunca ser gravada automaticamente na nuvem só por abrir a página.
    nuvem.memoria.set(docId, JSON.stringify(fallback));
    return fallback;
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeSet(key, value) {
  const docId = DOC_POR_CHAVE[key];
  if (nuvem && docId) {
    const raw = JSON.stringify(value);
    if (nuvem.memoria.get(docId) === raw) return; // sem mudança: não escreve
    nuvem.memoria.set(docId, raw);
    nuvem.marcas.set(docId, (nuvem.marcas.get(docId) ?? 0) + 1);
    nuvem.gravar(docId, value);
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Armazenamento indisponível (modo privado, quota excedida, etc.) — falha em silêncio.
  }
}

export const storage = {
  carregarAtivos(fallback) {
    return safeGet(KEYS.ATIVOS, fallback);
  },
  salvarAtivos(ativos) {
    safeSet(KEYS.ATIVOS, ativos);
  },
  carregarMetasClasse(fallback) {
    return safeGet(KEYS.METAS_CLASSE, fallback);
  },
  salvarMetasClasse(metas) {
    safeSet(KEYS.METAS_CLASSE, metas);
  },
  carregarAporte(fallback) {
    return safeGet(KEYS.APORTE, fallback);
  },
  salvarAporte(valor) {
    safeSet(KEYS.APORTE, valor);
  },
  carregarExcluidos(fallback) {
    return safeGet(KEYS.EXCLUIDOS, fallback);
  },
  salvarExcluidos(lista) {
    safeSet(KEYS.EXCLUIDOS, lista);
  },
  carregarBrapiToken() {
    return safeGet(KEYS.BRAPI_TOKEN, "");
  },
  salvarBrapiToken(token) {
    safeSet(KEYS.BRAPI_TOKEN, token);
  },
  carregarHistorico() {
    return safeGet(KEYS.HISTORICO, []);
  },
  salvarHistorico(historico) {
    safeSet(KEYS.HISTORICO, historico);
  },
  carregarProventos() {
    return safeGet(KEYS.PROVENTOS, CACHE_PROVENTOS_VAZIO);
  },
  salvarProventos(cache) {
    safeSet(KEYS.PROVENTOS, cache);
  },
  carregarParametros(fallback) {
    return safeGet(KEYS.PARAMETROS, fallback);
  },
  salvarParametros(parametros) {
    safeSet(KEYS.PARAMETROS, parametros);
  },
  carregarSnapshots() {
    return safeGet(KEYS.SNAPSHOTS, []);
  },
  salvarSnapshots(snapshots) {
    safeSet(KEYS.SNAPSHOTS, snapshots);
  },
  carregarIndices() {
    return safeGet(KEYS.INDICES, { buscadoEm: null, cdi: [], ipca: [] });
  },
  salvarIndices(indices) {
    safeSet(KEYS.INDICES, indices);
  },
  limparTudo() {
    Object.values(KEYS).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        /* noop */
      }
    });
  },
};
