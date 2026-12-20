-- Carteira do usuário: ativos de mercado (ações, FIIs, ETFs, BDRs) e renda fixa lançada à mão.
-- Cada pessoa só enxerga a própria carteira (nem o administrador).
create table public.positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'market' check (kind in ('market', 'fixed')),
  symbol text check (symbol is null or symbol ~ '^[A-Za-z0-9.^=-]{1,15}$'),
  name text check (name is null or char_length(name) between 1 and 80),
  qty numeric not null default 0 check (qty >= 0),
  avg_price numeric check (avg_price is null or avg_price >= 0),
  invested numeric check (invested is null or invested >= 0),
  current_value numeric check (current_value is null or current_value >= 0),
  currency text not null default 'BRL' check (currency in ('BRL', 'USD')),
  created_at timestamptz not null default now(),
  check ((kind = 'market' and symbol is not null) or (kind = 'fixed' and name is not null))
);
create unique index positions_market_uidx on public.positions (user_id, symbol) where kind = 'market';
create unique index positions_fixed_uidx on public.positions (user_id, name) where kind = 'fixed';

alter table public.positions enable row level security;
create policy positions_all on public.positions for all to authenticated
  using (user_id = auth.uid() and public.is_active())
  with check (user_id = auth.uid() and public.is_active());
revoke all on public.positions from anon;
grant select, insert, update, delete on public.positions to authenticated;
