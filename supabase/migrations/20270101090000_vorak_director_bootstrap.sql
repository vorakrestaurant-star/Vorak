-- VORAK v0.7: secure first-director bootstrap
-- The Edge Function verifies the confirmed Auth user before calling this RPC.
create schema if not exists private;

create or replace function private.bootstrap_vorak_director(
  p_user_id uuid,
  p_email text,
  p_restaurant_name text,
  p_display_name text,
  p_login_alias text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_restaurant_id uuid;
begin
  if p_user_id is null
     or lower(trim(coalesce(p_email, ''))) <> 'kokoubrekun@gmail.com'
     or trim(coalesce(p_restaurant_name, '')) = ''
     or trim(coalesce(p_display_name, '')) = ''
     or lower(trim(coalesce(p_login_alias, ''))) <> 'directeur.bongout@vorak.app' then
    raise exception 'Bootstrap request not permitted';
  end if;

  if exists (select 1 from public.director_profiles) then
    raise exception 'VORAK initial director has already been configured';
  end if;

  insert into public.restaurants (name, currency)
  values (left(trim(p_restaurant_name), 60), 'XOF')
  returning id into v_restaurant_id;

  insert into public.restaurant_members (restaurant_id, user_id, role, active)
  values (v_restaurant_id, p_user_id, 'director', true);

  insert into public.director_profiles (user_id, restaurant_id, display_name, login_alias)
  values (p_user_id, v_restaurant_id, left(trim(p_display_name), 80), lower(trim(p_login_alias)));

  return v_restaurant_id;
end;
$$;

revoke all on function private.bootstrap_vorak_director(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function private.bootstrap_vorak_director(uuid, text, text, text, text) to service_role;
