-- VORAK v0.6 — cloud synchronization foundation
-- Apply only in a dedicated Supabase project for VORAK.
-- This migration does not alter the existing local IndexedDB database.

create extension if not exists pgcrypto;

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'XOF',
  created_at timestamptz not null default now()
);

create table if not exists public.restaurant_members (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('director','cashier','server','cook','stock')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);

create table if not exists public.orders (
  id uuid primary key,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_number integer,
  table_account_id uuid,
  channel text not null check (channel in ('table','counter')),
  status text not null default 'pending' check (status in ('pending','preparing','ready','cancelled')),
  total integer not null check (total >= 0),
  paid integer not null default 0 check (paid >= 0),
  items jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  device_id text
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  amount integer not null check (amount > 0),
  method text not null check (method in ('cash','tmoney','flooz')),
  received_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  device_id text
);

create table if not exists public.table_sessions (
  id uuid primary key,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_number integer not null check (table_number between 1 and 6),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opened_by uuid references auth.users(id),
  closed_by uuid references auth.users(id),
  device_id text
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  device_id text
);

create index if not exists orders_restaurant_created_idx
  on public.orders (restaurant_id, created_at desc);
create index if not exists payments_restaurant_created_idx
  on public.payments (restaurant_id, created_at desc);
create index if not exists audit_logs_restaurant_created_idx
  on public.audit_logs (restaurant_id, created_at desc);
create index if not exists table_sessions_restaurant_table_idx
  on public.table_sessions (restaurant_id, table_number, closed_at);

create or replace function public.is_restaurant_member(target_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = target_restaurant
      and m.user_id = auth.uid()
      and m.active = true
  );
$$;

alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.table_sessions enable row level security;
alter table public.audit_logs enable row level security;

create policy "restaurant members can read restaurant"
on public.restaurants for select
using (public.is_restaurant_member(id));

create policy "members can read their memberships"
on public.restaurant_members for select
using (user_id = auth.uid() or public.is_restaurant_member(restaurant_id));

create policy "members can read orders"
on public.orders for select
using (public.is_restaurant_member(restaurant_id));

create policy "members can create orders"
on public.orders for insert
with check (public.is_restaurant_member(restaurant_id));

create policy "members can update orders"
on public.orders for update
using (public.is_restaurant_member(restaurant_id))
with check (public.is_restaurant_member(restaurant_id));

create policy "members can read payments"
on public.payments for select
using (public.is_restaurant_member(restaurant_id));

create policy "members can create payments"
on public.payments for insert
with check (public.is_restaurant_member(restaurant_id));

create policy "members can read table sessions"
on public.table_sessions for select
using (public.is_restaurant_member(restaurant_id));

create policy "members can create table sessions"
on public.table_sessions for insert
with check (public.is_restaurant_member(restaurant_id));

create policy "members can update table sessions"
on public.table_sessions for update
using (public.is_restaurant_member(restaurant_id))
with check (public.is_restaurant_member(restaurant_id));

create policy "members can read audit logs"
on public.audit_logs for select
using (public.is_restaurant_member(restaurant_id));

create policy "members can append audit logs"
on public.audit_logs for insert
with check (public.is_restaurant_member(restaurant_id));

-- IMPORTANT: create the first restaurant and its director membership
-- from a trusted setup step after the director signs up. Do not expose
-- the service-role key in the browser or commit secrets to GitHub.
