/**
 * lib/nuvem/supabase.js
 *
 * Acesso à tabela `carteira_docs` (ver supabase/schema.sql). Uma linha por
 * pedaço da carteira, por usuário; a RLS do banco limita cada um às próprias
 * linhas, então as consultas aqui não precisam filtrar por usuário para
 * segurança — o filtro por `user_id` no Realtime é só para não receber eventos
 * de outros.
 */

export const TABELA = "carteira_docs";
export const DOCS_NUVEM = ["ativos", "metasClasse", "aporte", "excluidos", "historico", "parametros", "snapshots"];
// Postgres 23514 = violação de CHECK: o banco ainda não recebeu supabase/migracoes/2026-12-02-novos-docs.sql
const VIOLACAO_CHECK = "23514";

/** Lê todos os documentos do usuário logado: `{ [docId]: valor }`. */
export async function carregarDocs(cliente) {
  const { data, error } = await cliente.from(TABELA).select("doc_id, valor");
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).filter((linha) => DOCS_NUVEM.includes(linha.doc_id)).map((linha) => [linha.doc_id, linha.valor])
  );
}

/** Grava vários documentos de uma vez (usado na migração inicial). */
export async function enviarDocs(cliente, userId, dados) {
  const agora = new Date().toISOString();
  const linhas = Object.entries(dados)
    .filter(([docId]) => DOCS_NUVEM.includes(docId))
    .map(([docId, valor]) => ({ user_id: userId, doc_id: docId, valor, atualizado_em: agora }));
  if (linhas.length === 0) return;
  const { error } = await cliente.from(TABELA).upsert(linhas);
  if (error) throw error;
}

/** Função `escrever(docId, valor)` para o gravador. */
export function criarEscritor(cliente, userId) {
  return async (docId, valor) => {
    const { error } = await cliente
      .from(TABELA)
      .upsert({ user_id: userId, doc_id: docId, valor, atualizado_em: new Date().toISOString() });
    if (error?.code === VIOLACAO_CHECK) {
      // Tentar de novo não adianta e travaria o logout: avisa uma vez e segue só na memória deste aparelho
      throw Object.assign(new Error(`o banco ainda não aceita "${docId}" — rode supabase/migracoes/2026-12-02-novos-docs.sql`), {
        permanente: true,
      });
    }
    if (error) throw error;
  };
}

/**
 * Assina mudanças feitas em outro aparelho. A cada evento relê o documento em
 * vez de confiar no payload (o Realtime pode omitir campos grandes, e o
 * histórico pode passar disso).
 *
 * @returns {() => void} cancela a assinatura
 */
export function assinarMudancas(cliente, userId, aoMudar, aoErro = () => {}, marcaLocal = () => 0) {
  const canal = cliente
    .channel(`carteira-${userId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: TABELA, filter: `user_id=eq.${userId}` },
      async (payload) => {
        const docId = payload.new?.doc_id;
        if (!DOCS_NUVEM.includes(docId)) return;
        const marca = marcaLocal(docId);
        const { data, error } = await cliente.from(TABELA).select("valor").eq("doc_id", docId).maybeSingle();
        if (error) return aoErro(`Falha ao receber atualização de "${docId}" (${error.message}).`);
        // Alteração local durante a leitura: o que voltou pode ser mais velho. O eco
        // da própria alteração local trará o valor certo.
        if (marcaLocal(docId) !== marca) return;
        if (data) aoMudar(docId, data.valor);
      }
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        aoErro("Sincronização ao vivo indisponível — alterações de outros aparelhos aparecem ao recarregar.");
      }
    });
  return () => cliente.removeChannel(canal);
}
