-- Registro con aprobación del administrador.
--
-- Flujo:
--   1. La persona se registra (queda como vendedor, approved = false).
--   2. No puede leer ni escribir datos de negocio hasta que un admin la apruebe.
--   3. El admin la habilita y le asigna el rol desde la app.
--
-- Los usuarios que ya existen quedan aprobados automáticamente (el ADD COLUMN
-- con DEFAULT true solo afecta a las filas existentes al momento de crearlo).

alter table public.profiles
  add column if not exists approved boolean not null default true;

-- Los usuarios nuevos arrancan sin aprobación.
alter table public.profiles
  alter column approved set default false;

-- Helper para RLS: ¿el usuario actual está aprobado?
create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(
    (select p.approved from public.profiles p where p.id = auth.uid()),
    false
  );
$function$;

-- Un usuario no aprobado no tiene rol operativo.
create or replace function public.user_role()
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when not coalesce((select approved from public.profiles where id = auth.uid()), false)
      then 'pendiente'
    else coalesce((select role::text from public.profiles where id = auth.uid()), 'vendedor')
  end;
$function$;

-- El auto-alta de perfil (si el trigger no llegó a crearlo) no puede
-- autoaprobarse: siempre entra como vendedor pendiente.
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role = 'vendedor' and approved = false);

-- El alta crea el perfil como vendedor pendiente.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.profiles (id, email, full_name, role, approved)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', 'Usuario'),
    'vendedor',
    false
  );
  return new;
end;
$function$;

-- Bloqueo real: ninguna tabla de negocio es accesible para un usuario sin
-- aprobar, aunque llame directo a la API con su token.
-- Se excluyen `profiles` (necesita leer su propio estado) y `error_logs`
-- (debe poder registrar errores desde el login).
do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname not in ('profiles', 'error_logs')
  loop
    execute format('drop policy if exists require_approved on public.%I', t.relname);
    execute format(
      'create policy require_approved on public.%I as restrictive for all to authenticated using (public.is_approved()) with check (public.is_approved())',
      t.relname
    );
  end loop;
end $$;
