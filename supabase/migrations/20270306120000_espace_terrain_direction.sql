-- Espace terrain de la direction (F-516, ADR 0675) : un membre de la direction qui va lui-même sur le
-- terrain a sa fiche de conseiller (code, carte, résultats), avec la même adresse et sans changer de rôle.

-- Ma fiche de conseiller : rôle « commercial », ou direction avec la double authentification.
-- Toutes les règles et fonctions de l'espace passent par ici.
create or replace function app.my_commercial_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.commercials c
  where c.user_id = (select auth.uid())
    and c.status = 'actif'
    and (app.jwt_role()::text = 'commercial' or app.is_admin())
$$;

-- Le responsable suit ses conseillers, pas la direction.
create or replace function app.lead_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.commercials c
  join auth.users u on u.id = c.user_id
  where c.status = 'actif' and not c.responsable and not c.compte_essai
    and u.raw_app_meta_data ->> 'role' is distinct from 'admin'
$$;

-- Membres de la direction qui n'ont pas encore d'espace terrain.
create function public.admin_field_space_candidates()
returns table (user_id uuid, nom text, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform app.require_admin();
  return query
  select u.id, nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), u.email::text
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  where u.raw_app_meta_data ->> 'role' = 'admin'
    and not exists (select 1 from public.commercials c where c.user_id = u.id)
  order by 2 nulls last, u.id;
end;
$$;
revoke execute on function public.admin_field_space_candidates() from public, anon;
grant execute on function public.admin_field_space_candidates() to authenticated;

-- Ouvre l'espace terrain d'un membre de la direction. Ni prime ni facture (statut « salarie ») ; son
-- rôle et ses droits dans l'administration ne changent pas.
create function public.admin_open_field_space(p_user_id uuid, p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_nom text;
  v_id uuid;
begin
  perform app.require_admin();
  if not exists (
    select 1 from auth.users u where u.id = p_user_id and u.raw_app_meta_data ->> 'role' = 'admin'
  ) then
    raise exception 'Choisissez un membre de la direction.' using errcode = '22023';
  end if;
  if exists (select 1 from public.commercials c where c.user_id = p_user_id) then
    raise exception 'Cette personne a déjà son espace terrain.' using errcode = '22023';
  end if;
  select btrim(concat_ws(' ', p.first_name, p.last_name)) into v_nom
  from public.profiles p where p.user_id = p_user_id;
  if char_length(coalesce(v_nom, '')) not between 1 and 120 then
    raise exception 'Son nom manque : il le renseigne d''abord dans « Mon compte ».' using errcode = '22023';
  end if;
  if v_code !~ '^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$' then
    raise exception 'Code invalide : 3 à 32 caractères, minuscules, chiffres et tirets.' using errcode = '22023';
  end if;
  if app.link_code_taken(v_code) then
    raise exception 'Ce code est déjà utilisé.' using errcode = '22023';
  end if;
  insert into public.commercials (user_id, code, nom, emploi, created_by)
  values (p_user_id, v_code, v_nom, 'salarie', (select auth.uid()))
  returning id into v_id;
  perform app.audit('commercial.cree', 'commercial', v_id, jsonb_build_object('code', v_code, 'direction', true));
  return v_id;
end;
$$;
revoke execute on function public.admin_open_field_space(uuid, text) from public, anon;
grant execute on function public.admin_open_field_space(uuid, text) to authenticated;
