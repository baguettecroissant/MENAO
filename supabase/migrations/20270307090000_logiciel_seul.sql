-- Logiciel seul (F-515, ADR 0674) : les outils de MENAO sans les demandes de chantier, pour un
-- artisan hors des départements ouverts, ou déjà débordé. Son dossier reste en brouillon : aucune
-- règle des artisans validés ne change, et il pourra le finir pour recevoir des chantiers.

alter table public.artisans add column logiciel boolean not null default false;
comment on column public.artisans.logiciel is
  'Utilise les outils sans recevoir de demandes (F-515) : jamais public, dossier en brouillon. Écrit par open_software_space.';

-- ---------------------------------------------------------------------------
-- La formule et ses options
-- ---------------------------------------------------------------------------
-- Jamais « ouverte » : elle n'apparaît ni dans les formules du site ni dans celles de l'inscription.
insert into public.plans (code, nom, accroche, prix_mensuel_ht_centimes, avantages, points, limites,
  stripe_lookup_key, stripe_lookup_key_annuel, ouverte, ordre, recommandee)
select 'logiciel', 'Logiciel', 'Les outils de MENAO, sans les demandes de chantier', 7900,
  '["Devis, factures et paiements en ligne", "Dépenses et envoi au comptable", "Agenda et suivi de chantier", "Manon, 300 questions par mois"]'::jsonb,
  '[]'::jsonb,
  jsonb_build_object(
    'comptes', 1, 'metiers', null, 'demandes_mois', 0, 'mise_en_avant', 0,
    'agents', jsonb_build_object(
      'lignes', 0, 'rappels', 'non', 'sms_mois', 0, 'recharges', false, 'secretaire', false,
      'situations', false, 'clients_pro', true, 'prix_a_jour', false, 'voix_minutes', 0,
      'appels_offres', false, 'paiement_fois', false, 'brouillon_devis', false,
      'comptable_avance', false, 'import_catalogue', false, 'assistante_minutes', 0,
      'devis_conversation', false, 'assistante_questions', 300)),
  'menao_logiciel_mensuel', 'menao_logiciel_annuel', false, 90, false
on conflict (code) do nothing;

-- Aucun écran des formules ne la lit, appli déjà installée comprise : elle a sa propre page.
alter policy "plans : lecture publique" on public.plans using (code <> 'logiciel');

create table public.software_options (
  code text primary key check (code ~ '^[a-z]{2,30}$'),
  nom text not null check (char_length(nom) between 1 and 60),
  detail text not null check (char_length(detail) between 1 and 200),
  prix_mensuel_ht_centimes integer not null check (prix_mensuel_ht_centimes > 0),
  -- Droits ajoutés à ceux de la formule (`plans.limites -> 'agents'`), et pendant l'essai.
  agents jsonb not null check (jsonb_typeof(agents) = 'object'),
  agents_essai jsonb not null check (jsonb_typeof(agents_essai) = 'object'),
  ouverte boolean not null default true,
  ordre smallint not null default 0
);
comment on table public.software_options is
  'Options de la formule Logiciel (F-515) : prix hors taxes par mois et droits ajoutés.';
alter table public.software_options enable row level security;
revoke all on public.software_options from anon, authenticated;
grant select on public.software_options to anon, authenticated;
create policy "software_options : lecture publique"
  on public.software_options for select to anon, authenticated using (true);

insert into public.software_options (code, nom, detail, prix_mensuel_ht_centimes, agents, agents_essai, ordre)
values
  ('manon', 'Manon au téléphone',
   'Elle répond à vos clients quand vous ne pouvez pas, et vous lui parlez de vive voix. 200 minutes par mois.',
   5900,
   '{"secretaire": true, "lignes": 1, "voix_minutes": 200, "assistante_minutes": 200}',
   '{"secretaire": true, "lignes": 1, "voix_minutes": 30, "assistante_minutes": 30}', 10),
  ('etudes', 'Plans et appels d''offres',
   'Déposez les plans ou le dossier de l''architecte, MENAO prépare le chiffrage avec vos prix. 10 plans par mois.',
   5900, '{"appels_offres": true}', '{"appels_offres": true}', 20);

-- ---------------------------------------------------------------------------
-- L'accès de chaque artisan
-- ---------------------------------------------------------------------------
create table public.software_access (
  artisan_id uuid primary key references public.artisans (id) on delete cascade,
  opened_at timestamptz not null default now(),
  trial_ends_at timestamptz not null,
  options text[] not null default '{}',
  -- L'artisan a demandé à recevoir des chantiers : il finit son dossier, ses outils restent ouverts.
  jobs_requested_at timestamptz
);
comment on table public.software_access is
  'Accès au logiciel seul (F-515) : essai et options. Écrit par les fonctions dédiées seulement.';
alter table public.software_access enable row level security;
revoke all on public.software_access from anon, authenticated;
grant select on public.software_access to authenticated;
create policy "software_access : lecture par l'artisan ou l'équipe"
  on public.software_access for select to authenticated
  using (artisan_id = (select app.my_artisan_id())
    or (select app.can_view(variadic array['artisans', 'argent'])));

-- Abonnement en cours : inchangé, plus l'essai du logiciel.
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
  ) or exists (
    select 1 from public.software_access w
    join public.artisans a on a.id = w.artisan_id and a.logiciel
    where w.artisan_id = p_artisan_id and w.trial_ends_at > now()
  )
$$;

-- Jamais public, même dossier validé, tant qu'il n'a pas pris une formule avec chantiers.
do $$
declare
  v_def text := pg_get_functiondef('app.artisan_is_visible(uuid)'::regprocedure);
  v_find text := 'a.status = ''valide'' and a.connect_charges_enabled';
begin
  if position(v_find in v_def) = 0 then raise exception 'artisan_is_visible a changé'; end if;
  execute replace(v_def, v_find, v_find || ' and not a.logiciel');
end $$;

-- Droits des agents : la formule en cours, plus les options du logiciel.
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
  v_option record;
  v_month date := app.paris_month(p_at);
  v_used int;
  v_included int;
  v_credits int;
begin
  if app.artisan_subscription_active(p_artisan_id) then
    select s.plan_code into v_plan from public.subscriptions s
    where s.artisan_id = p_artisan_id
      and not exists (select 1 from public.artisans a
        where a.id = p_artisan_id and a.logiciel and s.plan_code is distinct from 'logiciel' and a.status <> 'valide');
    if v_plan is null and exists (select 1 from public.artisans a where a.id = p_artisan_id and a.logiciel) then
      v_plan := 'logiciel';
    end if;
  end if;
  select p.limites -> 'agents' into v_agents from public.plans p where p.code = v_plan;
  v_agents := coalesce(v_agents, '{}'::jsonb);
  if v_plan = 'logiciel' then
    for v_option in
      select case when w.trial_ends_at > p_at then o.agents_essai else o.agents end as agents
      from public.software_access w
      join public.software_options o on o.code = any (w.options)
      where w.artisan_id = p_artisan_id
    loop
      v_agents := v_agents || v_option.agents;
    end loop;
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

-- ---------------------------------------------------------------------------
-- Ouvrir l'espace, choisir ses options, demander des chantiers
-- ---------------------------------------------------------------------------
create function public.open_software_space()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.artisans;
  v_end timestamptz;
begin
  select * into a from public.artisans where user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Aucune fiche artisan pour cet utilisateur.' using errcode = '42501';
  end if;
  if a.logiciel then
    select w.trial_ends_at into v_end from public.software_access w where w.artisan_id = a.id;
    return v_end;
  end if;
  if a.status <> 'brouillon' or a.compte_essai
     or exists (select 1 from public.subscriptions s where s.artisan_id = a.id) then
    raise exception 'software_unavailable' using errcode = '22023';
  end if;
  if a.siret is null or not coalesce(a.sirene_active, false) or a.raison_sociale is null then
    raise exception 'siret_unverified' using errcode = '22023';
  end if;
  if app.identity_blocked(a.id) then
    raise exception 'Votre inscription ne peut pas aboutir. Contactez l''équipe MENAO.' using errcode = '42501';
  end if;

  update public.artisans set logiciel = true where id = a.id;
  insert into public.software_access (artisan_id, trial_ends_at)
  values (a.id, now() + interval '30 days')
  on conflict (artisan_id) do update set opened_at = public.software_access.opened_at
  returning trial_ends_at into v_end;
  -- Rôle « artisan » (app_metadata, recopié dans profiles par trigger) : l'espace s'ouvre.
  update auth.users
  set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('role', 'artisan')
  where id = a.user_id;
  perform app.audit('artisan.logiciel', 'artisan', a.id, '{}'::jsonb);
  return v_end;
end;
$$;

create function public.my_software()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'fin_essai', w.trial_ends_at,
    'actif', app.artisan_subscription_active(a.id),
    'prix_centimes', (select p.prix_mensuel_ht_centimes from public.plans p where p.code = 'logiciel'),
    'chantiers_demandes_le', w.jobs_requested_at,
    'code_insee', a.adresse_code_insee,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object('code', o.code, 'nom', o.nom, 'detail', o.detail,
        'prix_centimes', o.prix_mensuel_ht_centimes, 'choisie', o.code = any (w.options),
        'minutes_essai', (o.agents_essai ->> 'voix_minutes')::int) order by o.ordre)
      from public.software_options o
      where o.ouverte or o.code = any (w.options)
    ), '[]'::jsonb))
  from public.software_access w
  join public.artisans a on a.id = w.artisan_id and a.logiciel
  where a.user_id = (select auth.uid())
$$;

create function public.set_software_option(p_option text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
begin
  if p_on and not exists (select 1 from public.software_options o where o.code = p_option and o.ouverte) then
    raise exception 'option_unavailable' using errcode = '22023';
  end if;
  update public.software_access w
  set options = case when p_on
    then (select array_agg(distinct x order by x) from unnest(w.options || p_option) x)
    else array_remove(w.options, p_option) end
  where w.artisan_id = v_artisan
    and app.artisan_subscription_active(v_artisan)
    and exists (select 1 from public.artisans a where a.id = v_artisan and a.logiciel);
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform app.audit('artisan.logiciel_option', 'artisan', v_artisan,
    jsonb_build_object('option', p_option, 'choisie', p_on));
end;
$$;

-- Recevoir des chantiers : le dossier se finit, les outils restent ouverts pendant ce temps.
create function public.request_software_jobs(p_on boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.software_access w
  set jobs_requested_at = case when p_on then coalesce(w.jobs_requested_at, now()) end
  from public.artisans a
  where a.id = w.artisan_id and a.logiciel and a.user_id = (select auth.uid())
    and (p_on or a.status = 'brouillon');
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

-- Dossier validé et formule avec chantiers prise : il devient un artisan comme les autres.
create function app.leave_software(p_artisan_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.artisans a set logiciel = false
  where a.id = p_artisan_id and a.logiciel and a.status = 'valide'
    and exists (
      select 1 from public.subscriptions s
      where s.artisan_id = a.id and s.status in ('trialing', 'active')
        and s.plan_code is distinct from 'logiciel')
$$;
create function app.leave_software_on_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.leave_software(new.artisan_id);
  return null;
end;
$$;
create function app.leave_software_on_validation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.leave_software(new.id);
  return null;
end;
$$;
create trigger subscriptions_leave_software
  after insert or update of status, plan_code on public.subscriptions
  for each row execute function app.leave_software_on_subscription();
create trigger artisans_leave_software
  after update of status on public.artisans
  for each row when (new.logiciel and new.status = 'valide')
  execute function app.leave_software_on_validation();

revoke execute on function app.leave_software(uuid), app.leave_software_on_subscription(),
  app.leave_software_on_validation() from public, anon, authenticated;
revoke execute on function public.open_software_space(), public.my_software(),
  public.set_software_option(text, boolean), public.request_software_jobs(boolean) from public, anon;
grant execute on function public.open_software_space(), public.my_software(),
  public.set_software_option(text, boolean), public.request_software_jobs(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- « Me prévenir » hors des départements ouverts
-- ---------------------------------------------------------------------------
create table public.area_alerts (
  email extensions.citext not null
    check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  departement text not null check (departement ~ '^(0[1-9]|[1-8][0-9]|9[0-5]|2[AB]|97[1-8]|98[678])$'),
  commune text not null check (char_length(commune) between 1 and 100),
  created_at timestamptz not null default now(),
  primary key (email, departement)
);
comment on table public.area_alerts is
  'Artisans à prévenir quand les demandes ouvrent chez eux (F-515). Un seul e-mail. TODO(legal) : durée de conservation.';
alter table public.area_alerts enable row level security;
revoke all on public.area_alerts from anon, authenticated;
grant select on public.area_alerts to authenticated;
create policy "area_alerts : lecture par l'équipe"
  on public.area_alerts for select to authenticated
  using ((select app.can_view(variadic array['artisans'])));

-- Ne dit jamais si l'adresse était déjà inscrite.
create function public.subscribe_area_alert(p_email text, p_departement text, p_commune text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.area_alerts (email, departement, commune)
  values (lower(btrim(p_email)), upper(btrim(p_departement)), left(btrim(p_commune), 100))
  on conflict (email, departement) do update set commune = excluded.commune;
end;
$$;
revoke execute on function public.subscribe_area_alert(text, text, text) from public;
grant execute on function public.subscribe_area_alert(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Les outils s'ouvrent, les relances d'inscription se taisent
-- ---------------------------------------------------------------------------
-- Chaque règle garde son texte en service ; `logiciel` est faux pour tous les artisans actuels,
-- leur résultat ne change pas. Un texte introuvable arrête la migration.
do $$
declare
  c_valide constant text := 'a.status = ''valide''';
  c_open constant text := '(a.status = ''valide'' or a.logiciel)';
  c_three constant text := 'a.status in (''valide'', ''suspendu'', ''radie'')';
  c_three_open constant text := '(a.status in (''valide'', ''suspendu'', ''radie'') or a.logiciel)';
  c_draft constant text := 'a.status = ''brouillon''';
  c_draft_only constant text := '(a.status = ''brouillon'' and not a.logiciel)';
  r record;
  v_oid oid;
  v_def text;
begin
  for r in
    select * from (values
      -- Espace et outils
      ('app', 'my_pro_artisan_id', 'status in (''valide'', ''suspendu'', ''radie'')',
        '(status in (''valide'', ''suspendu'', ''radie'') or logiciel)'),
      ('app', 'my_manager_pro_artisan_id', c_three, c_three_open),
      ('app', 'my_expense_inbound_artisan', c_three, c_three_open),
      ('public', 'expense_inbound_target', c_three, c_three_open),
      ('public', 'expense_ticket_artisan', c_three, c_three_open),
      ('public', 'add_expense_piece', c_three, c_three_open),
      ('public', 'add_expense_email_piece', c_three, c_three_open),
      ('public', 'add_received_einvoice', c_three, c_three_open),
      ('public', 'accountant_exports_due', c_three, c_three_open),
      ('app', 'tender_artisan', 'a.status in (''valide'', ''suspendu'')',
        '(a.status in (''valide'', ''suspendu'') or a.logiciel)'),
      ('app', 'assistant_prepares', c_valide, c_open),
      ('app', 'assistant_watch_sweep', c_valide, c_open),
      ('app', 'assistant_weather_sweep', c_valide, c_open),
      ('app', 'enqueue_recaps', c_valide, c_open),
      ('app', 'send_assistant_briefs', c_valide, c_open),
      ('app', 'send_auto_payment_reminders', c_valide, c_open),
      ('app', 'client_assistant_open', c_valide, c_open),
      ('app', 'secretary_line_included', c_valide, c_open),
      ('public', 'weather_wanted', c_valide, c_open),
      ('public', 'voice_secretary_context', c_valide, c_open),
      ('public', 'voice_secretary_record', 'id = p_artisan_id and status = ''valide''',
        'id = p_artisan_id and (status = ''valide'' or logiciel)'),
      ('public', 'visit_call_start', 'x.status = ''valide''', '(x.status = ''valide'' or x.logiciel)'),
      ('public', 'artisan_send_quote', 'if a.status <> ''valide'' then',
        'if a.status <> ''valide'' and not (a.logiciel and app.artisan_subscription_active(a.id)) then'),
      ('public', 'artisan_renew_quote', '(select status from public.artisans where id = q.artisan_id) <> ''valide''',
        'not exists (select 1 from public.artisans z where z.id = q.artisan_id
          and (z.status = ''valide'' or (z.logiciel and app.artisan_subscription_active(z.id))))'),
      -- Son SIRET ne change plus : ses devis et ses factures le portent.
      ('app', 'artisans_guard_update', 'if old.status <> ''brouillon'' then',
        'if old.status <> ''brouillon'' or old.logiciel then'),
      -- Contexte de l'espace
      ('public', 'pro_space_context', '''id'', a.id, ''status'', a.status,',
        '''id'', a.id, ''logiciel'', (
          select jsonb_build_object(''options'', w.options, ''fin_essai'', w.trial_ends_at)
          from public.software_access w where w.artisan_id = a.id and a.logiciel
        ), ''status'', case when a.logiciel then ''valide'' else a.status::text end,'),
      ('public', 'pro_space_context', '''charte'', v_team ->> ''role'' <> ''patron'' or exists (',
        '''charte'', v_team ->> ''role'' <> ''patron'' or exists (
          select 1 from public.artisans z where z.id = v_artisan and z.logiciel
        ) or exists ('),
      -- Ni relance d'inscription, ni dossier « bloqué », ni comptage des inscriptions
      ('app', 'remind_signup', c_draft, c_draft_only),
      ('public', 'admin_stalled_signups', c_draft, c_draft_only),
      ('app', 'commercial_artisan_attention', 'when a.status = ''brouillon'' then ''bloque''',
        'when a.status = ''brouillon'' and not a.logiciel then ''bloque'''),
      ('public', 'team_call_list', 'a.status in (''brouillon'', ''en_verification'')',
        'a.status in (''brouillon'', ''en_verification'') and not a.logiciel'),
      ('app', 'refresh_hot_contacts', 'a.status in (''brouillon'', ''en_verification'')',
        'a.status in (''brouillon'', ''en_verification'') and not a.logiciel'),
      ('app', 'commercial_alerts_for', 'where ca.commercial_id = p_commercial',
        'where ca.commercial_id = p_commercial and not a.logiciel'),
      ('app', 'launch_artisans', 'where not a.compte_essai', 'where not a.compte_essai and not a.logiciel')
    ) as t (ns, fn, find, put)
  loop
    select p.oid into strict v_oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = r.ns and p.proname = r.fn;
    v_def := pg_get_functiondef(v_oid);
    if position(r.find in v_def) = 0 then
      raise exception 'F-515 : texte introuvable dans %.%', r.ns, r.fn;
    end if;
    execute replace(v_def, r.find, r.put);
  end loop;
end $$;
