-- Registro de errores de la aplicación.
--
-- Visibilidad: cualquier usuario (o visitante en la pantalla de login) puede
-- INSERTAR un error; solo los administradores pueden LEER, EDITAR y BORRAR.
-- Aplicar en staging y en producción.

create table if not exists public.error_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  source text not null default 'manual',
  message text not null check (char_length(message) between 1 and 2000),
  stack text check (stack is null or char_length(stack) <= 20000),
  url text check (url is null or char_length(url) <= 500),
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  app_version text check (app_version is null or char_length(app_version) <= 50),
  context jsonb,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  resolved boolean not null default false
);

create index if not exists error_logs_created_at_idx
  on public.error_logs (created_at desc);

create index if not exists error_logs_unresolved_idx
  on public.error_logs (created_at desc) where resolved = false;

create index if not exists error_logs_user_id_idx
  on public.error_logs (user_id);

alter table public.error_logs enable row level security;

-- Insertar: permitido incluso sin sesión (errores de la pantalla de login).
drop policy if exists "error_logs insert" on public.error_logs;
create policy "error_logs insert" on public.error_logs
  for insert to anon, authenticated
  with check (true);

-- Leer: solo administradores.
drop policy if exists "error_logs select admin" on public.error_logs;
create policy "error_logs select admin" on public.error_logs
  for select to authenticated
  using (public.user_role() = 'admin');

-- Marcar como resuelto: solo administradores.
drop policy if exists "error_logs update admin" on public.error_logs;
create policy "error_logs update admin" on public.error_logs
  for update to authenticated
  using (public.user_role() = 'admin')
  with check (public.user_role() = 'admin');

-- Borrar: solo administradores.
drop policy if exists "error_logs delete admin" on public.error_logs;
create policy "error_logs delete admin" on public.error_logs
  for delete to authenticated
  using (public.user_role() = 'admin');
