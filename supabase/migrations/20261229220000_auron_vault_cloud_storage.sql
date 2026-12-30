-- Auron Vault optional cloud sync.
-- Only encrypted vault metadata is stored. The encryption key never leaves the browser.
create table if not exists public.auron_vault_cloud (
  user_id uuid primary key references auth.users(id) on delete cascade,
  vault_meta jsonb not null,
  schema_version integer not null default 1 check (schema_version = 1),
  updated_at timestamptz not null default now()
);

alter table public.auron_vault_cloud enable row level security;
revoke all on table public.auron_vault_cloud from public, anon;
grant select, insert, update, delete on table public.auron_vault_cloud to authenticated;

drop policy if exists "Auron users read own cloud vault" on public.auron_vault_cloud;
create policy "Auron users read own cloud vault"
  on public.auron_vault_cloud for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Auron users create own cloud vault" on public.auron_vault_cloud;
create policy "Auron users create own cloud vault"
  on public.auron_vault_cloud for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Auron users update own cloud vault" on public.auron_vault_cloud;
create policy "Auron users update own cloud vault"
  on public.auron_vault_cloud for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Auron users delete own cloud vault" on public.auron_vault_cloud;
create policy "Auron users delete own cloud vault"
  on public.auron_vault_cloud for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Anonymous Supabase sessions share the authenticated role; exclude them explicitly.
drop policy if exists "Auron permanent accounts only" on public.auron_vault_cloud;
create policy "Auron permanent accounts only"
  on public.auron_vault_cloud
  as restrictive
  for all
  to authenticated
  using ((select (auth.jwt()->>'is_anonymous')::boolean) is false)
  with check ((select (auth.jwt()->>'is_anonymous')::boolean) is false);
