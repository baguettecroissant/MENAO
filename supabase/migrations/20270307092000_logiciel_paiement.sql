-- Logiciel seul (F-515, ADR 0674), suite : ni essai ni gratuité. L'espace s'ouvre au premier
-- paiement, au mois et sans engagement ; les options suivent l'abonnement Stripe. Cet abonnement vit
-- dans software_access, à part des formules : ni prime, ni parrainage, ni dossier n'en dépendent.

drop function public.open_software_space();
drop function public.set_software_option(text, boolean);

alter table public.software_access
  drop column trial_ends_at,
  add column stripe_subscription_id text unique,
  add column status text not null default 'incomplete'
    check (status in ('trialing', 'active', 'past_due', 'incomplete', 'incomplete_expired', 'unpaid', 'canceled', 'paused')),
  add column past_due_since timestamptz,
  add column current_period_end timestamptz,
  add column cancel_at_period_end boolean not null default false,
  -- Options arrêtées mais déjà payées : { code: date de fin }.
  add column options_fin jsonb not null default '{}' check (jsonb_typeof(options_fin) = 'object');
comment on table public.software_access is
  'Abonnement au logiciel seul (F-515) et ses options, recopié de Stripe. Écrit par save_software_subscription seulement.';

alter table public.software_options
  drop column agents_essai,
  add column stripe_lookup_key text unique;
update public.software_options set stripe_lookup_key = 'menao_logiciel_' || code;
alter table public.software_options alter column stripe_lookup_key set not null;

-- ---------------------------------------------------------------------------
-- Accès en cours
-- ---------------------------------------------------------------------------
-- Même tolérance que les formules : 15 jours après un paiement refusé.
create function app.software_paid(p_artisan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.software_access w
    join public.artisans a on a.id = w.artisan_id and a.logiciel
    where w.artisan_id = p_artisan_id and (
      w.status in ('trialing', 'active')
      or (w.status = 'past_due' and coalesce(w.past_due_since, now()) > now() - interval '15 days')
    )
  )
$$;

create or replace function app.artisan_subscription_active(p_artisan_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.artisan_id = p_artisan_id and (
      s.status in ('trialing', 'active')
      or (s.status = 'past_due' and coalesce(s.past_due_since, now()) > now() - interval '15 days')
    )
  ) or app.software_paid(p_artisan_id)
$$;

-- Options ouvertes : celles de l'abonnement, et celles arrêtées jusqu'à la fin du mois payé.
create function app.software_options_open(p_artisan_id uuid, p_at timestamptz default now())
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(o.code order by o.ordre), '{}')
  from public.software_access w
  join public.software_options o
    on o.code = any (w.options) or (w.options_fin ->> o.code)::timestamptz > p_at
  where w.artisan_id = p_artisan_id and app.software_paid(p_artisan_id)
$$;

do $$
declare
  v_def text := pg_get_functiondef('app.artisan_agents(uuid, timestamptz)'::regprocedure);
  v_find text := 'select case when w.trial_ends_at > p_at then o.agents_essai else o.agents end as agents
      from public.software_access w
      join public.software_options o on o.code = any (w.options)
      where w.artisan_id = p_artisan_id';
begin
  if position(v_find in v_def) = 0 then raise exception 'artisan_agents a changé'; end if;
  execute replace(v_def, v_find, 'select o.agents from public.software_options o
      where o.code = any (app.software_options_open(p_artisan_id, p_at))');

  v_def := pg_get_functiondef('public.pro_space_context(text, text)'::regprocedure);
  v_find := 'jsonb_build_object(''options'', w.options, ''fin_essai'', w.trial_ends_at)';
  if position(v_find in v_def) = 0 then raise exception 'pro_space_context a changé'; end if;
  execute replace(v_def, v_find, 'jsonb_build_object(''options'', app.software_options_open(a.id),
            ''actif'', app.software_paid(a.id), ''impaye'', w.status in (''past_due'', ''unpaid''))');
end $$;

-- ---------------------------------------------------------------------------
-- L'offre, et l'abonnement de l'artisan connecté
-- ---------------------------------------------------------------------------
-- Prix publics : page de paiement et mise en place de Stripe (scripts/stripe-setup.mjs).
create function public.software_offer()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nom', p.nom, 'prix_centimes', p.prix_mensuel_ht_centimes, 'cle', p.stripe_lookup_key,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object('code', o.code, 'nom', o.nom, 'detail', o.detail,
        'prix_centimes', o.prix_mensuel_ht_centimes, 'cle', o.stripe_lookup_key) order by o.ordre)
      from public.software_options o where o.ouverte), '[]'::jsonb))
  from public.plans p where p.code = 'logiciel'
$$;

create or replace function public.my_software()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'actif', app.software_paid(a.id),
    'impaye', w.status in ('past_due', 'unpaid'),
    'fin_periode', w.current_period_end,
    'arret', w.cancel_at_period_end,
    'prix_centimes', (select p.prix_mensuel_ht_centimes from public.plans p where p.code = 'logiciel'),
    'chantiers_demandes_le', w.jobs_requested_at,
    'code_insee', a.adresse_code_insee,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object('code', o.code, 'nom', o.nom, 'detail', o.detail,
        'prix_centimes', o.prix_mensuel_ht_centimes, 'choisie', o.code = any (w.options),
        'jusqua', case when not o.code = any (w.options)
          and (w.options_fin ->> o.code)::timestamptz > now() then w.options_fin ->> o.code end)
        order by o.ordre)
      from public.software_options o
      where o.ouverte or o.code = any (w.options)
    ), '[]'::jsonb))
  from public.software_access w
  join public.artisans a on a.id = w.artisan_id and a.logiciel
  where a.user_id = (select auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Écritures : Edge Functions seulement (billing-software, stripe-webhook)
-- ---------------------------------------------------------------------------
-- Avant de payer : « ok », ou ce qui empêche d'ouvrir l'espace. Rien n'est encaissé sinon.
create function public.software_can_subscribe(p_artisan_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.artisans;
begin
  select * into a from public.artisans where id = p_artisan_id;
  if not found then return 'forbidden'; end if;
  if app.software_paid(a.id) then return 'already_subscribed'; end if;
  if a.status <> 'brouillon' or a.compte_essai
     or exists (select 1 from public.subscriptions s where s.artisan_id = a.id
       and s.status not in ('canceled', 'incomplete_expired')) then
    return 'software_unavailable';
  end if;
  if a.siret is null or not coalesce(a.sirene_active, false) or a.raison_sociale is null then
    return 'siret_unverified';
  end if;
  if app.identity_blocked(a.id) then return 'software_unavailable'; end if;
  return 'ok';
end;
$$;

-- État relu chez Stripe, recopié tel quel : rejouable sans effet. Le premier paiement ouvre l'espace.
create function public.save_software_subscription(
  p_artisan_id uuid,
  p_subscription_id text,
  p_status text,
  p_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_option_keys text[]
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.artisans;
  w public.software_access;
  c_open constant text[] := array['trialing', 'active', 'past_due'];
  v_options text[];
  v_fin jsonb;
begin
  select * into a from public.artisans where id = p_artisan_id for update;
  if not found then return false; end if;
  select * into w from public.software_access where artisan_id = a.id for update;
  -- Un ancien abonnement terminé n'écrase pas celui en cours.
  if w.stripe_subscription_id is distinct from p_subscription_id
     and w.status = any (c_open) and not p_status = any (c_open) then
    return false;
  end if;
  -- Paiement jamais abouti : rien à ouvrir.
  if w.artisan_id is null and not p_status = any (c_open) then return false; end if;

  select coalesce(array_agg(o.code order by o.ordre), '{}') into v_options
  from public.software_options o where o.stripe_lookup_key = any (p_option_keys);
  -- Option retirée en cours de mois : payée jusqu'à la fin de la période, elle reste ouverte.
  select coalesce(jsonb_object_agg(x.code, x.fin), '{}'::jsonb) into v_fin
  from (
    select f.key as code, f.value #>> '{}' as fin from jsonb_each(coalesce(w.options_fin, '{}')) f
    where (f.value #>> '{}')::timestamptz > now() and not f.key = any (v_options)
    union
    select r, w.current_period_end::text from unnest(w.options) r
    where w.stripe_subscription_id = p_subscription_id and not r = any (v_options)
      and w.current_period_end > now() and not coalesce(w.options_fin, '{}') ? r
  ) x;
  if w.stripe_subscription_id is distinct from p_subscription_id then v_fin := '{}'; end if;

  insert into public.software_access (artisan_id, stripe_subscription_id, status, past_due_since,
    current_period_end, cancel_at_period_end, options, options_fin)
  values (a.id, p_subscription_id, p_status, case when p_status in ('past_due', 'unpaid') then now() end,
    p_period_end, coalesce(p_cancel_at_period_end, false), v_options, v_fin)
  on conflict (artisan_id) do update set
    stripe_subscription_id = excluded.stripe_subscription_id,
    status = excluded.status,
    past_due_since = case when excluded.past_due_since is not null
      then coalesce(public.software_access.past_due_since, excluded.past_due_since) end,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    options = excluded.options,
    options_fin = excluded.options_fin;

  if p_status in ('trialing', 'active') and not a.logiciel and a.status = 'brouillon'
     and not exists (select 1 from public.subscriptions s where s.artisan_id = a.id
       and s.status in ('trialing', 'active', 'past_due')) then
    update public.artisans set logiciel = true where id = a.id;
    -- Rôle « artisan » (app_metadata, recopié dans profiles par trigger) : l'espace s'ouvre.
    update auth.users
    set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('role', 'artisan')
    where id = a.user_id;
    perform app.audit('artisan.logiciel', 'artisan', a.id, '{}'::jsonb);
  end if;
  return true;
end;
$$;

revoke execute on function app.software_options_open(uuid, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.software_can_subscribe(uuid),
  public.save_software_subscription(uuid, text, text, timestamptz, boolean, text[])
  from public, anon, authenticated;
grant execute on function public.software_can_subscribe(uuid),
  public.save_software_subscription(uuid, text, text, timestamptz, boolean, text[]) to service_role;
revoke execute on function public.software_offer() from public;
grant execute on function public.software_offer() to anon, authenticated, service_role;
