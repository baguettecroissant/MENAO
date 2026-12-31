-- Option « plans de l'architecte » pour la formule Premium (F-492, ADR 0653).
--
-- L'outil d'Ultimate (appels d'offres, lecture des plans, questions sur un plan) s'ouvre à une
-- entreprise en Premium quand la direction de MENAO active l'option sur sa fiche. Le nombre de
-- plans par mois se lit dans la formule : 5 avec l'option, 10 en Ultimate. Aucun prix ici.

-- ---------------------------------------------------------------- limites des formules
-- plans_mois : plans lus par mois compris dans la formule. plans_option_mois : plans lus par mois
-- quand l'option est active ; absent, la formule ne propose pas l'option.
update public.plans
set limites = jsonb_set(limites, '{agents,plans_mois}', coalesce((
  select s.value from public.platform_settings s
  where s.key = 'plan_lectures_mois' and jsonb_typeof(s.value) = 'number'), '10'::jsonb), true)
where code = 'entreprise';
update public.plans
set limites = jsonb_set(limites, '{agents,plans_option_mois}', '5'::jsonb, true)
where code = 'premium';
-- Le nombre inclus ne se règle plus qu'à un endroit.
delete from public.platform_settings where key = 'plan_lectures_mois';

-- ---------------------------------------------------------------- options d'une entreprise
create table public.artisan_options (
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  option text not null check (option in ('plans')),
  activated_at timestamptz not null default now(),
  activated_by uuid references auth.users (id) on delete set null,
  primary key (artisan_id, option)
);
create index artisan_options_activated_by_idx on public.artisan_options (activated_by);
comment on table public.artisan_options is
  'Options ajoutées à la formule d''une entreprise par la direction (F-492, ADR 0653). Une ligne : option active.';

alter table public.artisan_options enable row level security;
revoke all on public.artisan_options from public, anon, authenticated;
grant select on public.artisan_options to authenticated;
-- L'entreprise connaît ses droits par my_ai_agents() ; la ligne elle-même est pour l'équipe MENAO.
create policy "artisan_options : lecture par l'équipe qui voit les artisans"
  on public.artisan_options for select to authenticated
  using ((select app.can_view('artisans')));

/** Active ou coupe une option sur la fiche d'un artisan (direction seule), avec une trace au journal. */
create function public.admin_set_artisan_option(p_artisan_id uuid, p_option text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_offered boolean;
  v_changed integer;
begin
  perform app.require_admin();
  if p_option is distinct from 'plans' or p_active is null then
    raise exception 'Option inconnue.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.artisans a where a.id = p_artisan_id) then
    raise exception 'Artisan introuvable.' using errcode = '22023';
  end if;
  if p_active then
    select s.plan_code, coalesce((p.limites #>> '{agents,plans_option_mois}')::int, 0) > 0
    into v_plan, v_offered
    from public.subscriptions s
    join public.plans p on p.code = s.plan_code
    where s.artisan_id = p_artisan_id;
    if not coalesce(v_offered, false) then
      raise exception 'Cette option s''ajoute à la formule Premium.' using errcode = '22023';
    end if;
    insert into public.artisan_options (artisan_id, option, activated_by)
    values (p_artisan_id, p_option, (select auth.uid()))
    on conflict (artisan_id, option) do nothing;
  else
    delete from public.artisan_options where artisan_id = p_artisan_id and option = p_option;
  end if;
  get diagnostics v_changed = row_count;
  if v_changed > 0 then
    perform app.audit('artisan.option', 'artisan', p_artisan_id,
      jsonb_strip_nulls(jsonb_build_object('option', p_option, 'active', p_active, 'formule', v_plan)));
  end if;
end;
$$;
revoke all on function public.admin_set_artisan_option(uuid, text, boolean) from public, anon;
grant execute on function public.admin_set_artisan_option(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------- droits de l'entreprise
-- Un seul endroit : le site, l'application, l'assistante et les Edge Functions lisent tous
-- app.artisan_agents. L'option ne compte que si la formule en cours la propose.
create or replace function app.artisan_agents(p_artisan_id uuid, p_at timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_agents jsonb;
  v_month date := app.paris_month(p_at);
  v_used int;
  v_included int;
  v_credits int;
begin
  if app.artisan_subscription_active(p_artisan_id) then
    select s.plan_code into v_plan from public.subscriptions s where s.artisan_id = p_artisan_id;
  end if;
  select p.limites -> 'agents' into v_agents from public.plans p where p.code = v_plan;
  v_agents := coalesce(v_agents, '{}'::jsonb);
  if coalesce((v_agents ->> 'plans_option_mois')::int, 0) > 0
    and not coalesce((v_agents ->> 'appels_offres')::boolean, false)
    and exists (select 1 from public.artisan_options o where o.artisan_id = p_artisan_id and o.option = 'plans')
  then
    v_agents := v_agents || jsonb_build_object(
      'appels_offres', true, 'plans_mois', (v_agents ->> 'plans_option_mois')::int);
  end if;
  v_included := greatest(coalesce((v_agents ->> 'voix_minutes')::int, 0), 0) * 60;
  select coalesce(sum(u.seconds), 0)::int into v_used
  from public.voice_usage u where u.artisan_id = p_artisan_id and u.month = v_month;
  select coalesce(sum(c.seconds), 0)::int into v_credits
  from public.voice_credits c where c.artisan_id = p_artisan_id;
  return jsonb_build_object(
    'formule', v_plan,
    'agents', v_agents,
    'mois', v_month,
    'secondes_incluses', v_included,
    'secondes_utilisees', v_used,
    'secondes_recharge', greatest(v_credits, 0),
    'secondes_restantes', greatest(v_included - v_used, 0) + greatest(v_credits, 0)
  );
end;
$$;

create or replace function app.plan_reading_quota(p_artisan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'used', (
      select count(*)::int from public.tender_plan_readings r
      where r.artisan_id = p_artisan
        and r.created_at >= (date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
    ),
    'limit', greatest(coalesce((app.artisan_agents(p_artisan) #>> '{agents,plans_mois}')::int, 0), 0)
  )
$$;

do $$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.tender_artisan()'::regprocedure);
  v_new text := replace(v_def, 'Les appels d''''offres sont inclus dans la formule Ultimate.',
    'Les appels d''''offres sont inclus dans Ultimate, et en option avec Premium.');
begin
  if v_new = v_def then
    raise exception 'app.tender_artisan : message introuvable';
  end if;
  execute v_new;
end;
$$;

-- ---------------------------------------------------------------- comparatif des formules
do $$
declare
  v_lines integer;
begin
  update public.plan_features
  set valeurs = valeurs || jsonb_build_object('premium',
    case libelle when 'DPGF créé depuis un plan' then 'En option · 5 plans par mois' else 'En option' end)
  where libelle in ('DPGF créé depuis un plan', 'Appels d''offres : DPGF chiffré avec vos prix',
    'Questions à MENAO sur vos plans');
  get diagnostics v_lines = row_count;
  if v_lines <> 3 then
    raise exception 'Comparatif : 3 lignes attendues, % trouvées', v_lines;
  end if;
end;
$$;

-- Carte Premium : l'option annoncée « à venir » est là.
do $$
declare
  v_points jsonb;
begin
  select jsonb_agg(case when x.point ->> 'fort' = 'En option'
      then jsonb_set(x.point, '{texte}', to_jsonb(replace(x.point ->> 'texte', '· à venir', '· 5 plans par mois')))
      else x.point end order by x.n)
  into v_points
  from public.plans p
  cross join lateral jsonb_array_elements(p.points) with ordinality as x (point, n)
  where p.code = 'premium';
  if v_points::text not like '%5 plans par mois%' then
    raise exception 'Carte Premium : option introuvable';
  end if;
  update public.plans set points = v_points where code = 'premium';
end;
$$;
