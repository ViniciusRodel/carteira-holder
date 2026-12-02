-- Carteira Holder — esquema do banco (Supabase / Postgres)
-- Rodar uma vez no SQL Editor do projeto Supabase.
--
-- Cada usuário tem um "documento" por pedaço da carteira (ativos, metasClasse,
-- aporte, excluidos, historico, parametros, snapshots), com o valor em JSON. RLS garante que cada
-- usuário só enxerga e altera as próprias linhas.

create table if not exists public.carteira_docs (
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  doc_id        text        not null check (doc_id in ('ativos', 'metasClasse', 'aporte', 'excluidos', 'historico', 'parametros', 'snapshots')),
  valor         jsonb       not null,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, doc_id)
);

alter table public.carteira_docs enable row level security;

drop policy if exists "dono le" on public.carteira_docs;
drop policy if exists "dono insere" on public.carteira_docs;
drop policy if exists "dono altera" on public.carteira_docs;
drop policy if exists "dono apaga" on public.carteira_docs;

create policy "dono le"     on public.carteira_docs for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono insere" on public.carteira_docs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dono altera" on public.carteira_docs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dono apaga"  on public.carteira_docs for delete to authenticated using ((select auth.uid()) = user_id);

-- Usuários anônimos (sem login) não têm acesso nenhum.
revoke all on public.carteira_docs from anon;

-- Realtime: avisa os outros aparelhos quando uma linha muda (respeita a RLS).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'carteira_docs'
  ) then
    alter publication supabase_realtime add table public.carteira_docs;
  end if;
end $$;
