-- Offre de lancement et formules tranchées (F-233, ADR 0431), décisions de l'utilisateur du
-- 03/12/2026 (maquette du lot 93) :
-- - prix de référence barré sur chaque formule (190 / 500 / 1 500 € HT), tarif en vigueur réservé
--   aux 500 premiers artisans ; places restantes lues par `launch_offer()` ;
-- - cartes des formules : ce que chacune ajoute à la précédente (`plans.points`) ;
-- - paiement au démarrage (échéancier en plusieurs tranches) : Premium et Ultimate seulement,
--   refusé par la base en formule Base ;
-- - lectures de plans (DPGF depuis un plan) : 30 par mois et par entreprise.
--
-- TODO(legal) : annonce d'une réduction de prix (prix de référence barré, durée de l'offre, tarif
-- « garanti tant que vous restez abonné ») à faire valider par l'avocat avant l'ouverture des
-- paiements. Le prix de référence se retire en vidant `prix_reference_ht_centimes`, l'offre en
-- passant `offre_lancement.active` à faux.

-- ---------------------------------------------------------------------------
-- 1. Prix de référence et points des cartes
-- ---------------------------------------------------------------------------
alter table public.plans
  add column prix_reference_ht_centimes integer,
  add column points jsonb not null default '[]'::jsonb check (jsonb_typeof(points) = 'array'),
  add constraint plans_prix_reference_check
    check (prix_reference_ht_centimes is null or prix_reference_ht_centimes > prix_mensuel_ht_centimes);

comment on column public.plans.prix_reference_ht_centimes is
  'Prix mensuel HT de référence, barré pendant l''offre de lancement (centimes). Vide : rien n''est barré.';
comment on column public.plans.points is
  'Points de la carte de la formule : [{"fort": début en gras, "texte": suite, "absent": non compris}].';

update public.plans set
  prix_reference_ht_centimes = 19000,
  points = '[
    {"texte": "Devis, factures et signature en ligne"},
    {"texte": "Dictée intelligente du devis"},
    {"texte": "Acompte et solde payés en ligne"},
    {"texte": "Fiche publique et avis vérifiés"},
    {"texte": "Manon, secrétaire au téléphone", "absent": true},
    {"texte": "Rappels SMS à vos clients", "absent": true}
  ]'::jsonb
where code = 'base';

update public.plans set
  prix_reference_ht_centimes = 50000,
  points = '[
    {"fort": "Manon répond au téléphone", "texte": "et prend vos rendez-vous · 300 min"},
    {"fort": "Rappels SMS", "texte": "à vos clients · 100 par mois"},
    {"fort": "Devis préparé", "texte": "en conversation avec Manon"},
    {"fort": "Suivi des paiements", "texte": "et relance des impayés"},
    {"texte": "Paiement en plusieurs tranches, dès le démarrage"},
    {"texte": "Import de votre catalogue, prix tenus à jour"}
  ]'::jsonb
where code = 'premium';

update public.plans set
  prix_reference_ht_centimes = 150000,
  points = '[
    {"fort": "Appels d''offres", "texte": ": DPGF chiffré avec vos prix"},
    {"fort": "DPGF créé depuis un plan", "texte": ", questions sur vos plans"},
    {"fort": "1 000 minutes", "texte": "de Manon · 300 SMS"},
    {"texte": "Rappels à vos clients par appel et par SMS"}
  ]'::jsonb
where code = 'entreprise';

-- ---------------------------------------------------------------------------
-- 2. Offre de lancement : places et places restantes
-- ---------------------------------------------------------------------------
insert into public.platform_settings (key, value)
values ('offre_lancement', '{"active": true, "places": 500}'::jsonb)
on conflict (key) do nothing;

-- Lue par les pages publiques : aucun nom, seulement des nombres. Une place est prise par chaque
-- entreprise dont l'abonnement est en cours (essai compris).
create function public.launch_offer()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with reglage as (
    select
      coalesce((s.value ->> 'active')::boolean, false) as active,
      greatest(coalesce((s.value ->> 'places')::int, 0), 0) as places
    from public.platform_settings s
    where s.key = 'offre_lancement' and jsonb_typeof(s.value) = 'object'
  ), prises as (
    select count(*)::int as n from public.subscriptions
    where status in ('trialing', 'active', 'past_due')
  )
  select coalesce(
    (select jsonb_build_object(
      'active', r.active,
      'places', r.places,
      'restantes', greatest(r.places - p.n, 0))
     from reglage r, prises p),
    jsonb_build_object('active', false, 'places', 0, 'restantes', 0))
$$;
revoke execute on function public.launch_offer() from public;
grant execute on function public.launch_offer() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Paiement au démarrage : Premium et Ultimate
-- ---------------------------------------------------------------------------
update public.plans
set limites = jsonb_set(coalesce(limites, '{}'::jsonb), '{agents,echeancier}',
  to_jsonb(code in ('premium', 'entreprise')), true);

-- Les deux fonctions sont complétées en place (jamais recopiées) : après le contrôle des
-- pourcentages, une tranche au démarrage exige le droit de la formule.
do $do$
declare
  v_def text;
  v_line text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.set_payment_defaults(integer, integer)'::regprocedure);
  v_line := 'perform app.check_payment_schedule(p_deposit_percent, p_start_percent);';
  if pg_catalog.strpos(v_def, v_line) = 0 then
    raise exception 'set_payment_defaults : contrôle de l''échéancier introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_line, v_line || '
  if coalesce(p_start_percent, 0) > 0 then
    perform app.plan_right_artisan(v_artisan, ''echeancier'');
  end if;');

  v_def := pg_catalog.pg_get_functiondef(
    'public.artisan_send_quote(uuid, integer, date, integer, boolean, integer)'::regprocedure);
  v_line := 'perform app.check_payment_schedule(p_deposit_percent, coalesce(p_start_percent, 0));';
  if pg_catalog.strpos(v_def, v_line) = 0 then
    raise exception 'artisan_send_quote : contrôle de l''échéancier introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_line, v_line || '
  if coalesce(p_start_percent, 0) > 0 then
    perform app.plan_right_artisan(q.artisan_id, ''echeancier'');
  end if;');
end;
$do$;

-- Une entreprise en formule Base ne garde pas de tranche au démarrage par défaut.
update public.artisans a
set default_start_percent = 0
where a.default_start_percent > 0
  and not coalesce((app.artisan_agents(a.id) -> 'agents' ->> 'echeancier')::boolean, false);

-- ---------------------------------------------------------------------------
-- 4. Lectures de plans : 30 par mois et par entreprise
-- ---------------------------------------------------------------------------
create table public.tender_plan_readings (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  tender_id uuid references public.tenders (id) on delete set null,
  created_at timestamptz not null default now()
);
create index tender_plan_readings_artisan_idx on public.tender_plan_readings (artisan_id, created_at);
create index tender_plan_readings_tender_idx on public.tender_plan_readings (tender_id);

alter table public.tender_plan_readings enable row level security;
revoke all on public.tender_plan_readings from anon, authenticated;
grant select on public.tender_plan_readings to authenticated;
-- Lecture par l'entreprise (patron, chef d'équipe) ou un admin ; écriture par les fonctions.
create policy "tender_plan_readings : lecture par l'entreprise ou un admin"
  on public.tender_plan_readings for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()) or (select app.is_admin()));

insert into public.platform_settings (key, value) values ('plan_lectures_mois', '30')
  on conflict (key) do nothing;

-- Lectures de plans du mois (heure de Paris) de l'entreprise, et le nombre inclus.
create function app.plan_reading_quota(p_artisan uuid)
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
    'limit', coalesce((
      select (s.value #>> '{}')::int from public.platform_settings s
      where s.key = 'plan_lectures_mois' and jsonb_typeof(s.value) = 'number'
    ), 30)
  )
$$;
revoke execute on function app.plan_reading_quota(uuid) from public, anon, authenticated;

create function public.artisan_plan_reading_quota()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return app.plan_reading_quota(app.tender_artisan());
end;
$$;
revoke execute on function public.artisan_plan_reading_quota() from public, anon;
grant execute on function public.artisan_plan_reading_quota() to authenticated;

-- Une lecture de plans réussie : comptée dans le mois. La limite est vérifiée avant la lecture
-- (artisan_plan_reading_quota) : une lecture qui échoue n'est pas comptée.
create function public.artisan_record_plan_reading(p_tender_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
begin
  insert into public.tender_plan_readings (artisan_id, tender_id) values (t.artisan_id, t.id);
end;
$$;
revoke execute on function public.artisan_record_plan_reading(uuid) from public, anon;
grant execute on function public.artisan_record_plan_reading(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Comparatif : le nombre de lectures de plans
-- ---------------------------------------------------------------------------
update public.plan_features
set valeurs = '{"base": false, "premium": false, "entreprise": "30 lectures par mois"}'::jsonb
where libelle = 'DPGF créé depuis un plan';

-- ---------------------------------------------------------------------------
-- 6. Bilan de l'essai : ce que la formule a fait pour l'entreprise depuis sa mise en ligne
-- ---------------------------------------------------------------------------
-- Pour le patron, pendant l'essai : appels pris par Manon, devis préparés avec elle, impayés
-- relancés. Des nombres seulement ; rien hors essai.
create function public.my_trial_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'formule', s.plan_code,
    'fin', s.trial_end,
    'appels', (
      select count(*)::int from public.voice_usage u
      where u.artisan_id = s.artisan_id and u.agent = 'secretaire' and u.created_at >= s.essai_demarre_le),
    'devis', (
      select count(*)::int from public.voice_usage u
      where u.artisan_id = s.artisan_id and u.agent = 'devis' and u.created_at >= s.essai_demarre_le),
    'relances', (
      select count(*)::int from public.payment_reminders r
      where r.artisan_id = s.artisan_id and r.sent_at >= s.essai_demarre_le)
  )
  from public.subscriptions s
  where s.artisan_id = app.my_owned_artisan_id()
    and s.status = 'trialing'
    and s.essai_demarre_le is not null
    and s.trial_end is not null
$$;
revoke execute on function public.my_trial_summary() from public, anon;
grant execute on function public.my_trial_summary() to authenticated;
