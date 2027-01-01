-- VORAK v0.8: shared, tenant-isolated records for multi-device synchronization.
create table if not exists public.restaurant_records (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  entity_type text not null check (entity_type in ('settings','users','products','orders','tables','expenses','stockMoves','auditLogs')),
  record_id text not null check (char_length(record_id) between 1 and 180),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  device_id text,
  deleted_at timestamptz,
  primary key (restaurant_id, entity_type, record_id)
);

create index if not exists restaurant_records_sync_idx
  on public.restaurant_records (restaurant_id, updated_at);

create or replace function public.touch_restaurant_record()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

drop trigger if exists restaurant_records_touch_updated_at on public.restaurant_records;
create trigger restaurant_records_touch_updated_at
before update on public.restaurant_records
for each row execute function public.touch_restaurant_record();

alter table public.restaurant_records enable row level security;
revoke all on public.restaurant_records from anon, authenticated;
grant select, insert, update, delete on public.restaurant_records to authenticated;

drop policy if exists "restaurant members read synced records" on public.restaurant_records;
create policy "restaurant members read synced records"
on public.restaurant_records for select to authenticated
using (private.is_restaurant_member(restaurant_id));

drop policy if exists "restaurant members insert synced records" on public.restaurant_records;
create policy "restaurant members insert synced records"
on public.restaurant_records for insert to authenticated
with check (private.is_restaurant_member(restaurant_id));

drop policy if exists "restaurant members update synced records" on public.restaurant_records;
create policy "restaurant members update synced records"
on public.restaurant_records for update to authenticated
using (private.is_restaurant_member(restaurant_id))
with check (private.is_restaurant_member(restaurant_id));

drop policy if exists "restaurant members delete synced records" on public.restaurant_records;
create policy "restaurant members delete synced records"
on public.restaurant_records for delete to authenticated
using (private.is_restaurant_member(restaurant_id));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'restaurant_records'
  ) then
    alter publication supabase_realtime add table public.restaurant_records;
  end if;
end;
$$;
