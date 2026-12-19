-- Juros & Ações: perfis com liberação pelo administrador, lista de ativos e simulações salvas.
-- ATENÇÃO: troque o e-mail do administrador abaixo se for outro.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table public.watchlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Za-z0-9.^=-]{1,15}$'),
  position int not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, symbol)
);

create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  params jsonb not null,
  created_at timestamptz not null default now()
);
create index simulations_user_idx on public.simulations (user_id, created_at desc);

-- Funções auxiliares (security definer evita recursão de RLS)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin and status = 'active' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select status = 'active' from public.profiles where id = auth.uid()), false)
$$;

-- Cria o perfil quando alguém se cadastra. O administrador já nasce liberado.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, status, is_admin)
  values (
    new.id, new.email,
    case when lower(new.email) = 'augustorocha029@gmail.com' then 'active' else 'pending' end,
    lower(new.email) = 'augustorocha029@gmail.com'
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Admin altera status; ninguém altera is_admin pela API
create or replace function public.admin_set_status(target uuid, new_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if new_status not in ('pending', 'active', 'blocked') then raise exception 'invalid status'; end if;
  if target = auth.uid() then raise exception 'não é possível alterar o próprio acesso'; end if;
  update public.profiles set status = new_status where id = target;
end $$;

create or replace function public.touch_last_seen() returns void
language sql security definer set search_path = public as $$
  update public.profiles set last_seen_at = now() where id = auth.uid()
$$;

-- RLS
alter table public.profiles enable row level security;
alter table public.watchlist enable row level security;
alter table public.simulations enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy watchlist_all on public.watchlist for all to authenticated
  using (user_id = auth.uid() and public.is_active())
  with check (user_id = auth.uid() and public.is_active());

create policy simulations_all on public.simulations for all to authenticated
  using (user_id = auth.uid() and public.is_active())
  with check (user_id = auth.uid() and public.is_active());

-- Sem policy de insert/update/delete em profiles: só as funções acima mexem nela.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.watchlist, public.simulations to authenticated;
revoke execute on function public.admin_set_status, public.touch_last_seen, public.is_admin, public.is_active from public, anon;
grant execute on function public.admin_set_status, public.touch_last_seen, public.is_admin, public.is_active to authenticated;
