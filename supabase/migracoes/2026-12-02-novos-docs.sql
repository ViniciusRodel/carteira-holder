-- Carteira Holder — migração 2026-12-02: novos documentos "parametros" (regras do rebalanceamento)
-- e "snapshots" (foto diária do patrimônio). Rodar uma vez no SQL Editor do Supabase,
-- ANTES de publicar a versão que usa esses documentos. Pode rodar de novo sem problema.

alter table public.carteira_docs drop constraint if exists carteira_docs_doc_id_check;
alter table public.carteira_docs add constraint carteira_docs_doc_id_check
  check (doc_id in ('ativos', 'metasClasse', 'aporte', 'excluidos', 'historico', 'parametros', 'snapshots'));

-- Verificação: deve aparecer UMA restrição "check", listando os 7 documentos acima.
-- Se aparecer outra com só 5 documentos (nome diferente do padrão), apague-a com
-- alter table public.carteira_docs drop constraint <nome>;
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.carteira_docs'::regclass and contype = 'c';
