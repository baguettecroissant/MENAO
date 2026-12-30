-- F-484 (ADR 0645) : conseillers salariés.
--
-- Un conseiller est agent commercial indépendant (cas d'origine) ou salarié de MENAO. Un salarié
-- n'a ni RSAC, ni attestation Urssaf, ni RIB, ni facture à fournir, et le barème de primes des
-- indépendants ne le concerne pas : aucune prime n'est créée pour lui, donc aucun relevé. Ses
-- artisans, ses alertes et sa formation ne changent pas. Sa rémunération relève de son contrat de
-- travail : MENAO ne l'affiche pas ici.

alter table public.commercials
  add column emploi text not null default 'independant'
  constraint commercials_emploi_check check (emploi in ('independant', 'salarie'));
comment on column public.commercials.emploi is
  'independant : agent commercial (primes, relevés, factures) ; salarie : contrat de travail, sans primes ici (F-484).';

-- Statut choisi par l'équipe. Refusé tant qu'une prime attend : elle disparaîtrait de son espace.
create function public.admin_set_commercial_emploi(p_id uuid, p_emploi text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_act('commerciaux');
  if p_emploi is null or p_emploi not in ('independant', 'salarie') then
    raise exception 'Statut inconnu.' using errcode = '22023';
  end if;
  if p_emploi = 'salarie' and exists (
    select 1 from public.commercial_bonuses b
    where b.commercial_id = p_id and b.status in ('en_attente', 'validee')
  ) then
    raise exception 'Des primes sont en cours : payez-les ou annulez-les avant de passer ce conseiller en salarié.'
      using errcode = '22023';
  end if;
  update public.commercials set emploi = p_emploi where id = p_id;
  if not found then
    raise exception 'Commercial introuvable.' using errcode = '22023';
  end if;
  perform app.audit('commercial.emploi', 'commercial', p_id, jsonb_build_object('emploi', p_emploi));
end;
$$;
revoke execute on function public.admin_set_commercial_emploi(uuid, text) from public, anon;
grant execute on function public.admin_set_commercial_emploi(uuid, text) to authenticated;

-- Fonctions reprises telles qu'elles sont en service, avec le cas du salarié.

CREATE OR REPLACE FUNCTION app.commercial_onboarding_json(p_commercial uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'emploi', c.emploi,
    'contrat_depose_le', o.contrat_depose_le,
    'contrat_signe_le', o.contrat_signe_le,
    'contrat', o.contrat_path is not null,
    'rsac_numero', o.rsac_numero,
    'rsac_greffe', o.rsac_greffe,
    'urssaf_deposee_le', o.urssaf_deposee_le,
    'rib_depose_le', o.rib_depose_le,
    'ecran_installe_le', o.ecran_installe_le,
    'badge_vu_le', o.badge_vu_le,
    'rappels', coalesce((pr.notification_preferences #>> '{email,rappels}')::boolean, true),
    'push', exists (select 1 from public.web_push_subscriptions w where w.user_id = c.user_id),
    'facturation', exists (select 1 from public.commercial_billing bi where bi.commercial_id = c.id),
    'modules', coalesce((
      select jsonb_object_agg(r.module, r.score)
      from public.commercial_formation_results r where r.commercial_id = c.id
    ), '{}'::jsonb),
    'meilleur_entrainement', (
      select max(t.score) from public.commercial_trainings t where t.commercial_id = c.id
    ),
    'premier_prospect', exists (
      select 1 from public.prospect_briefs b
      join public.prospect_follows f on f.prospect_id = b.prospect_id
      where f.commercial_id = c.id
    )
  )
  from public.commercials c
  left join public.commercial_onboarding o on o.commercial_id = c.id
  left join public.profiles pr on pr.user_id = c.user_id
  where c.id = p_commercial
$function$;

CREATE OR REPLACE FUNCTION app.create_commercial_bonus(p_artisan_id uuid, p_kind commercial_bonus_kind)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_commercial uuid;
  v_delai int;
  v_emploi text;
  v_user uuid;
begin
  select ca.commercial_id, c.emploi, c.user_id into v_commercial, v_emploi, v_user
  from public.commercial_attributions ca
  join public.commercials c on c.id = ca.commercial_id and c.status = 'actif'
  where ca.artisan_id = p_artisan_id;
  if v_commercial is null then
    return;
  end if;
  -- Salarié : pas de prime, mais la bonne nouvelle, une seule fois par artisan et par étape.
  if v_emploi = 'salarie' then
    if not exists (
      select 1 from public.notifications n
      where n.user_id = v_user and n.type = 'conseiller_prime'
        and n.data ->> 'artisan_id' = p_artisan_id::text and n.data ->> 'kind' = p_kind::text
    ) then
      perform app.notify(v_user, 'conseiller_prime', jsonb_build_object(
        'kind', p_kind,
        'entreprise', (select coalesce(a.nom_commercial, a.raison_sociale) from public.artisans a
          where a.id = p_artisan_id),
        'artisan_id', p_artisan_id,
        'salarie', true
      ));
    end if;
    return;
  end if;
  select s.delai_validation_jours into v_delai from public.commercial_bonus_settings s;
  insert into public.commercial_bonuses (commercial_id, artisan_id, kind, validate_after)
  values (v_commercial, p_artisan_id, p_kind, now() + make_interval(days => coalesce(v_delai, 30)))
  on conflict do nothing;
end;
$function$;

CREATE OR REPLACE FUNCTION public.commercial_gains()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := app.my_commercial_id();
  v_now timestamp := now() at time zone 'Europe/Paris';
  v_month timestamptz := date_trunc('month', v_now) at time zone 'Europe/Paris';
  v_year timestamptz := date_trunc('year', v_now) at time zone 'Europe/Paris';
  v_validation int := (select s.prime_validation_centimes from public.commercial_bonus_settings s);
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  -- Salarié : le barème des indépendants ne le concerne pas.
  if exists (select 1 from public.commercials c where c.id = v_me and c.emploi = 'salarie') then
    return jsonb_build_object('mois_centimes', 0, 'validations_mois', 0, 'abonnements_mois', 0,
      'payes_annee_centimes', 0, 'mois', '[]'::jsonb, 'a_venir', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'mois_centimes', (
      select coalesce(sum(app.commercial_bonus_expected_cents(b)), 0) from public.commercial_bonuses b
      where b.commercial_id = v_me and b.status <> 'annulee' and b.created_at >= v_month),
    'validations_mois', (
      select count(*) from public.commercial_bonuses b
      where b.commercial_id = v_me and b.status <> 'annulee' and b.kind = 'validation' and b.created_at >= v_month),
    'abonnements_mois', (
      select count(*) from public.commercial_bonuses b
      where b.commercial_id = v_me and b.status <> 'annulee' and b.kind = 'abonnement' and b.created_at >= v_month),
    'payes_annee_centimes', (
      select coalesce(sum(b.amount_cents), 0) from public.commercial_bonuses b
      where b.commercial_id = v_me and b.status = 'payee' and b.paid_at >= v_year),
    'mois', coalesce((
      select jsonb_agg(jsonb_build_object('mois', to_char(m, 'YYYY-MM'), 'centimes', (
        select coalesce(sum(app.commercial_bonus_expected_cents(b)), 0) from public.commercial_bonuses b
        where b.commercial_id = v_me and b.status <> 'annulee'
          and b.created_at >= m at time zone 'Europe/Paris'
          and b.created_at < (m + interval '1 month') at time zone 'Europe/Paris')) order by m)
      from generate_series(date_trunc('month', v_now) - interval '5 months', date_trunc('month', v_now), interval '1 month') m
    ), '[]'::jsonb),
    'a_venir', coalesce((
      select jsonb_agg(x order by x ->> 'ordre', x ->> 'artisan')
      from (
        select jsonb_build_object('ordre', '1', 'artisan', coalesce(a.nom_commercial, a.raison_sociale, '—'),
          'etape', 'verification', 'date', null, 'plan', null, 'centimes', v_validation) as x
        from public.commercial_attributions ca join public.artisans a on a.id = ca.artisan_id
        where ca.commercial_id = v_me and a.status = 'en_verification'
          and not exists (select 1 from public.commercial_bonuses b where b.artisan_id = a.id and b.kind = 'validation')
        union all
        select jsonb_build_object('ordre', '2', 'artisan', coalesce(a.nom_commercial, a.raison_sociale, '—'),
          'etape', 'essai', 'date', sub.trial_end, 'plan', sub.plan_code,
          'centimes', app.commercial_subscription_bonus_cents(sub.plan_code))
        from public.commercial_attributions ca join public.artisans a on a.id = ca.artisan_id
        join public.subscriptions sub on sub.artisan_id = a.id
        where ca.commercial_id = v_me and sub.status = 'trialing'
          and not exists (select 1 from public.commercial_bonuses b where b.artisan_id = a.id and b.kind = 'abonnement')
        union all
        select jsonb_build_object('ordre', '3', 'artisan', coalesce(a.nom_commercial, a.raison_sociale, '—'),
          'etape', 'dossier', 'date', null, 'plan', null, 'centimes', v_validation)
        from public.commercial_attributions ca join public.artisans a on a.id = ca.artisan_id
        where ca.commercial_id = v_me and a.status = 'brouillon'
          and not exists (select 1 from public.commercial_bonuses b where b.artisan_id = a.id and b.kind = 'validation')
      ) t
    ), '[]'::jsonb)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.commercial_results()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := app.my_commercial_id();
  v_month timestamp := date_trunc('month', now() at time zone 'Europe/Paris');
  v_settings public.commercial_bonus_settings;
  v_result jsonb;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  select * into v_settings from public.commercial_bonus_settings;
  -- Salarié : le barème des indépendants ne le concerne pas.
  if exists (select 1 from public.commercials c where c.id = v_me and c.emploi = 'salarie') then
    v_settings.prime_validation_centimes := null;
    v_settings.prime_abonnement_centimes := null;
    v_settings.prime_abonnement_premium_centimes := null;
    v_settings.prime_abonnement_entreprise_centimes := null;
  end if;

  with mine as (
    select
      date_trunc('month', ca.created_at at time zone 'Europe/Paris') as signup_month,
      a.status = 'valide' as is_validated,
      case when a.status = 'valide' then date_trunc('month', (
        select max(r.created_at) from public.artisan_reviews r
        where r.artisan_id = a.id and r.decision = 'valide'
      ) at time zone 'Europe/Paris') end as validated_month,
      s.first_paid_at is not null as is_subscribed,
      date_trunc('month', s.first_paid_at at time zone 'Europe/Paris') as subscribed_month
    from public.commercial_attributions ca
    join public.artisans a on a.id = ca.artisan_id
    left join public.subscriptions s on s.artisan_id = ca.artisan_id
    where ca.commercial_id = v_me
  ),
  months as (
    select g.m from generate_series(v_month - interval '5 months', v_month, interval '1 month') as g (m)
  )
  select jsonb_build_object(
    'signups', (select count(*) from mine),
    'validated', (select count(*) from mine where mine.is_validated),
    'subscribed', (select count(*) from mine where mine.is_subscribed),
    'signups_month', (select count(*) from mine where mine.signup_month = v_month),
    'validated_month', (select count(*) from mine where mine.validated_month = v_month),
    'subscribed_month', (select count(*) from mine where mine.subscribed_month = v_month),
    'by_month', (
      select jsonb_agg(jsonb_build_object(
        'month', to_char(months.m, 'YYYY-MM'),
        'signups', (select count(*) from mine where mine.signup_month = months.m),
        'validated', (select count(*) from mine where mine.validated_month = months.m),
        'subscribed', (select count(*) from mine where mine.subscribed_month = months.m)
      ) order by months.m)
      from months
    ),
    'pipeline', (
      select jsonb_build_object(
        'followed', count(*),
        'a_contacter', count(*) filter (where f.status = 'a_contacter'),
        'rdv_pris', count(*) filter (where f.status = 'rdv_pris'),
        'demo_faite', count(*) filter (where f.status = 'demo_faite'),
        'pas_interesse', count(*) filter (where f.status = 'pas_interesse')
      )
      from public.prospect_follows f
      where f.commercial_id = v_me
    ),
    'bonuses', (
      select jsonb_build_object(
        'pending', count(*) filter (where b.status = 'en_attente'),
        'validated_cents', coalesce(sum(b.amount_cents) filter (where b.status = 'validee'), 0),
        'paid_cents', coalesce(sum(b.amount_cents) filter (where b.status = 'payee'), 0)
      )
      from public.commercial_bonuses b
      where b.commercial_id = v_me
    ),
    'prime_validation_centimes', v_settings.prime_validation_centimes,
    'prime_abonnement_centimes', v_settings.prime_abonnement_centimes,
    'prime_abonnement_premium_centimes',
      coalesce(v_settings.prime_abonnement_premium_centimes, v_settings.prime_abonnement_centimes),
    'prime_abonnement_entreprise_centimes',
      coalesce(v_settings.prime_abonnement_entreprise_centimes, v_settings.prime_abonnement_centimes),
    'objectif_valides_mois', v_settings.objectif_valides_mois
  ) into v_result;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.commercial_tour(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := app.my_commercial_id();
  v_tour public.commercial_tours;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  select * into v_tour from public.commercial_tours t where t.id = p_id and t.commercial_id = v_me;
  if v_tour.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'id', v_tour.id,
    'status', v_tour.status,
    'duree', v_tour.duree,
    'metiers', to_jsonb(v_tour.metiers),
    'distance_m', v_tour.distance_m,
    'created_at', v_tour.created_at,
    'ended_at', v_tour.ended_at,
    'inscriptions', (
      select count(*) from public.commercial_attributions a
      where a.commercial_id = v_me
        and a.created_at between v_tour.created_at and coalesce(v_tour.ended_at, now())
    ),
    'prime_validation_centimes', (
      select s.prime_validation_centimes from public.commercial_bonus_settings s
      where exists (select 1 from public.commercials c where c.id = v_me and c.emploi = 'independant')
      limit 1
    ),
    'stops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'position', s.position,
        'prospect_id', p.id,
        'nom', coalesce(p.enseigne, p.denomination),
        'ape_code', p.ape_code,
        'adresse', p.adresse,
        'commune', p.commune,
        'lat', extensions.st_y(p.location::extensions.geometry),
        'lng', extensions.st_x(p.location::extensions.geometry),
        'rge', p.rge,
        'tranche_effectif', p.tranche_effectif,
        'date_creation', p.date_creation,
        'outcome', s.outcome,
        'visited_at', s.visited_at,
        'phone', case when f.commercial_id = v_me then f.phone end,
        'next_action_at', case when f.commercial_id = v_me then f.next_action_at end,
        'accroche', case when f.commercial_id = v_me then b.content ->> 'openingQuestion' end
      ) order by s.position)
      from public.commercial_tour_stops s
      join public.prospects p on p.id = s.prospect_id
      left join public.prospect_follows f on f.prospect_id = p.id
      left join public.prospect_briefs b on b.prospect_id = f.prospect_id
      where s.tour_id = v_tour.id
    ), '[]'::jsonb)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION app.send_urssaf_reminders(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_sent integer := 0;
  v_row record;
begin
  for v_row in
    select o.commercial_id, c.user_id, (o.urssaf_deposee_le + interval '6 months')::date as expire_le
    from public.commercial_onboarding o
    join public.commercials c on c.id = o.commercial_id
    where c.status = 'actif' and c.user_id is not null and c.emploi = 'independant'
      and o.urssaf_deposee_le is not null
      and v_today >= (o.urssaf_deposee_le + interval '6 months')::date - 15
      and (o.urssaf_rappel_le is null or o.urssaf_rappel_le < o.urssaf_deposee_le)
    for update of o
  loop
    perform app.notify(v_row.user_id, 'conseiller_urssaf',
      jsonb_build_object('expire_le', v_row.expire_le));
    update public.commercial_onboarding set urssaf_rappel_le = v_today
    where commercial_id = v_row.commercial_id;
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$function$;

CREATE OR REPLACE FUNCTION app.send_pace_weekly(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_local timestamp := p_now at time zone 'Europe/Paris';
  v_week date := date_trunc('week', v_local)::date;
  v_settings public.launch_settings;
  v_team bigint;
  v_sent integer := 0;
  v_row record;
begin
  select * into v_settings from public.launch_settings for update;
  if not v_settings.email_lundi
     or extract(isodow from v_local) <> 1 or extract(hour from v_local) < 8
     or v_settings.email_lundi_envoye >= v_week then
    return 0;
  end if;
  update public.launch_settings set email_lundi_envoye = v_week where id;
  select count(*) into v_team from app.launch_artisans() l where l.valide_le is not null;
  for v_row in
    select c.id, c.user_id, c.emploi, c.rythme_semaine, app.commercial_start(c.created_at) as debut
    from public.commercials c
    where c.status = 'actif' and c.user_id is not null
      and date_trunc('week', app.commercial_start(c.created_at))::date < v_week
  loop
    perform app.notify(v_row.user_id, 'conseiller_semaine', jsonb_build_object(
      'semaine', v_week - 7,
      'salarie', case when v_row.emploi = 'salarie' then true end,
      'valides', coalesce((select v.valides from app.pace_validations() v
        where v.commercial_id = v_row.id and v.semaine = v_week - 7), 0),
      'objectif', app.pace_objective(v_row.debut, v_row.rythme_semaine, v_week - 7),
      'nouvel_objectif', app.pace_objective(v_row.debut, v_row.rythme_semaine, v_week),
      'equipe', v_team,
      'cible', v_settings.objectif_valides,
      'date_cible', v_settings.fin_recrutement,
      'conseils', coalesce((select w.tips from public.commercial_weekly_tips w
        where w.commercial_id = v_row.id and w.week_start = v_week), '[]'::jsonb)
    ));
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$function$;

CREATE OR REPLACE FUNCTION app.refresh_hot_contacts(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_new integer := 0;
  v_row record;
begin
  -- Terminés.
  update public.commercial_hot_contacts h set done_at = p_now
  where h.done_at is null and (
    exists (select 1 from public.artisans a where a.id = h.artisan_id and a.status in ('valide', 'refuse', 'suspendu'))
    or exists (select 1 from public.commercial_attributions ca where ca.artisan_id = h.artisan_id
      and (h.claimed_by is null or ca.commercial_id <> h.claimed_by))
    or exists (select 1 from public.tickets t where t.id = h.ticket_id and t.status = 'resolu' and h.claimed_by is null)
  );
  -- Gardés 7 jours sans suite.
  for v_row in
    select id from public.commercial_hot_contacts
    where done_at is null and claimed_at < p_now - interval '7 days'
  loop
    perform app.release_hot_contact(v_row.id);
  end loop;

  -- Nouveaux : artisans (pub d'abord, puis inscription pas finie), demandes de rappel.
  for v_row in
    insert into public.commercial_hot_contacts
      (source, artisan_id, company, trade, postal_code, city, first_name, phone, email, sector_commercials, offered_at)
    select
      case when k.canal in ('meta', 'google') then 'pub' else 'inscription' end,
      a.id, coalesce(a.nom_commercial, a.raison_sociale),
      (select t.label from public.artisan_trades at2 join public.trades t on t.code = at2.trade_code
        where at2.artisan_id = a.id order by t.sort_order limit 1),
      a.adresse_code_postal, a.adresse_commune, pr.first_name, pr.phone, u.email,
      app.sector_commercials(a.adresse_code_postal), p_now
    from public.artisans a
    join auth.users u on u.id = a.user_id
    left join public.profiles pr on pr.user_id = a.user_id
    left join public.acquisition_code_attributions aca on aca.artisan_id = a.id
    left join public.acquisition_codes k on k.id = aca.code_id
    where a.status in ('brouillon', 'en_verification')
      and a.created_at >= p_now - interval '60 days'
      and not exists (select 1 from public.commercial_attributions ca where ca.artisan_id = a.id)
      and not exists (select 1 from public.commercial_hot_contacts h where h.artisan_id = a.id)
      and (k.canal in ('meta', 'google')
        or (a.status = 'brouillon' and a.created_at <= p_now - interval '24 hours'))
    returning id, company, source, sector_commercials
  loop
    v_new := v_new + 1;
    perform app.notify(c.user_id, 'conseiller_contact',
      jsonb_build_object('entreprise', v_row.company, 'source', v_row.source, 'contact_id', v_row.id,
        'salarie', case when c.emploi = 'salarie' then true end))
    from public.commercials c where c.id = any (v_row.sector_commercials) and c.user_id is not null;
  end loop;
  insert into public.commercial_hot_contacts (source, ticket_id, first_name, trade, city, phone, email, offered_at)
  select 'rappel', t.id,
    left(nullif(btrim(substring(t.message from 'Prénom : ([^\n]+)')), ''), 80),
    left(nullif(btrim(substring(t.message from 'Métier : ([^\n]+)')), ''), 100),
    left(nullif(btrim(substring(t.message from 'Commune : ([^\n]+)')), ''), 100),
    t.contact_phone, t.contact_email, p_now
  from public.tickets t
  where t.type = 'rappel_pro' and t.status <> 'resolu' and t.created_at >= p_now - interval '14 days'
    and not exists (select 1 from public.commercial_hot_contacts h where h.ticket_id = t.id);
  return v_new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.commercial_card(p_code text)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select json_build_object(
    'code', c.code,
    'nom', c.nom,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'phone', p.phone,
    'email', u.email,
    'emploi', c.emploi
  )
  from public.commercials c
  join auth.users u on u.id = c.user_id
  left join public.profiles p on p.user_id = c.user_id
  where c.code = lower(btrim(p_code)) and c.status = 'actif'
$function$;
