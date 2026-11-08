/**
 * Cliente Supabase falso, em memória, com só o que o app usa:
 *  - from(TABELA).select(cols) / .select().eq().maybeSingle() / .upsert(linhas)
 *  - channel().on("postgres_changes", ..., cb).subscribe(cbStatus) / removeChannel()
 *  - auth.getSession / onAuthStateChange / signInWithPassword / signOut
 *
 * `emitirMudanca(linha)` simula outro aparelho gravando (atualiza a tabela e
 * dispara o Realtime).
 */
export function criarSupabaseFalso({ linhas = [], usuarios = {}, sessao = null, erroSelect = null, erroUpsert = null } = {}) {
  const tabela = new Map(linhas.map((l) => [l.doc_id, { ...l }]));
  const canais = new Set();
  const ouvintesAuth = new Set();
  const upserts = [];
  let sessaoAtual = sessao;

  const resposta = (data, error = null) => Promise.resolve({ data, error });

  function from() {
    return {
      select(colunas) {
        const todas = () => [...tabela.values()].map((l) => ({ doc_id: l.doc_id, valor: l.valor }));
        const consulta = {
          then: (ok, falha) => (erroSelect ? resposta(null, erroSelect) : resposta(todas())).then(ok, falha),
          eq: (_campo, docId) => ({
            maybeSingle: () => {
              const linha = tabela.get(docId);
              return resposta(linha ? (colunas === "valor" ? { valor: linha.valor } : linha) : null);
            },
          }),
        };
        return consulta;
      },
      upsert(entrada) {
        if (erroUpsert) return resposta(null, erroUpsert);
        const lista = Array.isArray(entrada) ? entrada : [entrada];
        lista.forEach((l) => tabela.set(l.doc_id, { ...l }));
        upserts.push(lista);
        return resposta(null);
      },
    };
  }

  function channel(nome) {
    const canal = {
      nome,
      handlers: [],
      on(_tipo, filtro, cb) {
        canal.handlers.push({ filtro, cb });
        return canal;
      },
      subscribe(cbStatus) {
        canal.cbStatus = cbStatus;
        canais.add(canal);
        cbStatus?.("SUBSCRIBED");
        return canal;
      },
    };
    return canal;
  }

  const auth = {
    getSession: () => resposta({ session: sessaoAtual }),
    onAuthStateChange(cb) {
      ouvintesAuth.add(cb);
      return { data: { subscription: { unsubscribe: () => ouvintesAuth.delete(cb) } } };
    },
    async signInWithPassword({ email, password }) {
      if (usuarios[email] !== password) {
        return { data: null, error: { code: "invalid_credentials", message: "Invalid login credentials", status: 400 } };
      }
      sessaoAtual = { user: { id: `id-${email}`, email } };
      ouvintesAuth.forEach((cb) => cb("SIGNED_IN", sessaoAtual));
      return { data: { session: sessaoAtual }, error: null };
    },
    async signOut() {
      sessaoAtual = null;
      ouvintesAuth.forEach((cb) => cb("SIGNED_OUT", null));
      return { error: null };
    },
  };

  return {
    from,
    channel,
    removeChannel: (canal) => canais.delete(canal),
    auth,
    // utilidades de teste
    tabela,
    upserts,
    canais,
    emitirMudanca(linha) {
      tabela.set(linha.doc_id, { ...linha });
      canais.forEach((c) => c.handlers.forEach((h) => h.cb({ new: linha })));
    },
  };
}
