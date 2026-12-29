-- Taille de chantiers dès l'inscription (F-473, ADR 0636) : la fourchette choisie avec les métiers
-- arrive avec les autres choix du parcours et se range sur la fiche. Absente (applications déjà
-- installées) ou hors des paliers : ignorée sans bloquer l'inscription, tous les chantiers comme
-- avant. Mêmes règles que public.set_artisan_job_range.
create or replace function app.apply_artisan_signup_job_range(p_artisan uuid, p_range jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min integer;
  v_max integer;
begin
  if p_range is null
     or coalesce(p_range ->> 'min_cents', '') !~ '^[0-9]{1,9}$'
     or coalesce(p_range ->> 'max_cents', '0') !~ '^[0-9]{1,9}$' then
    return;
  end if;
  v_min := (p_range ->> 'min_cents')::integer;
  v_max := (p_range ->> 'max_cents')::integer;
  if not app.is_job_size_step(v_min)
     or (v_max is not null and (not app.is_job_size_step(v_max) or v_max <= v_min)) then
    return;
  end if;
  update public.artisans set
    job_min_cents = v_min,
    job_max_cents = v_max,
    budget_minimum = case
      when v_min >= 5000000 then 'plus_50000'
      when v_min >= 1000000 then '15000_50000'
      when v_min >= 500000 then '5000_15000'
      when v_min >= 100000 then '1000_5000'
    end::public.project_budget
  where id = p_artisan;
end;
$$;
revoke execute on function app.apply_artisan_signup_job_range(uuid, jsonb)
  from public, anon, authenticated;

create or replace function app.apply_artisan_signup(p_artisan uuid, p_signup jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_signup -> 'partner_code') = 'string'
     and app.redeem_test_code(p_artisan, p_signup ->> 'partner_code') then
    perform app.apply_artisan_signup_attributions(p_artisan, p_signup - 'partner_code');
  else
    perform app.apply_artisan_signup_attributions(p_artisan, p_signup);
  end if;
  if jsonb_typeof(p_signup -> 'job_range') = 'object' then
    perform app.apply_artisan_signup_job_range(p_artisan, p_signup -> 'job_range');
  end if;
end;
$$;
