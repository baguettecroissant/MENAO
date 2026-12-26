-- Montants annoncés d'accord avec le contrat (F-382, ADR 0552) :
-- - année payée d'avance : 11 mois et non 10 (article 7.5, ANNUAL_FREE_MONTHS de @menao/core), dans le
--   rappel de fin d'essai et dans le revenu mensuel du back-office ;
-- - reconduction : prix de la deuxième année, au mois (articles 7.3 et 7.5 : le paiement d'avance ne
--   vaut que la première année).
-- Le reste de la fonction est celui de 20261120160100_engagement_abonnement.sql.
create or replace function app.remind_subscription_term(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  r record;
  v_first date;
  v_days int;
  v_step int;
  v_amount int;
  v_dates record;
begin
  for r in
    select s.id, s.trial_end, s.periodicite, a.user_id, p.nom, p.prix_mensuel_ht_centimes
    from public.subscriptions s
    join public.artisans a on a.id = s.artisan_id
    left join public.plans p on p.code = s.plan_code
    where s.status = 'trialing'
      and s.engagement_version is not null
      and s.essai_demarre_le is not null
      and s.trial_end is not null
      and s.arret_demande_le is null
      and not s.cancel_at_period_end
      and s.cancel_at is null
  loop
    v_first := (r.trial_end at time zone 'Europe/Paris')::date;
    v_days := v_first - v_today;
    v_step := case when v_days between 0 and 1 then 1 when v_days between 2 and 7 then 7 end;
    continue when v_step is null;
    continue when exists (
      select 1 from public.notifications n
      where n.type = 'essai_fin_proche'
        and n.data->>'subscription_id' = r.id::text
        and n.data->>'etape' = v_step::text
    );
    v_amount := case when r.periodicite = 'annuel'
      then r.prix_mensuel_ht_centimes * 11 else r.prix_mensuel_ht_centimes end;
    perform app.notify(r.user_id, 'essai_fin_proche', jsonb_build_object(
      'subscription_id', r.id,
      'etape', v_step,
      'formule', r.nom,
      'periodicite', r.periodicite,
      'montant_centimes', v_amount,
      'premier_paiement', v_first,
      'fin_engagement', (v_first + interval '12 months')::date - 1
    ));
  end loop;

  for r in
    select s.id, s.trial_end, a.user_id, p.nom,
      coalesce(p.prix_reference_ht_centimes, p.prix_mensuel_ht_centimes) as prix_suivant
    from public.subscriptions s
    join public.artisans a on a.id = s.artisan_id
    left join public.plans p on p.code = s.plan_code
    where s.status in ('active', 'past_due')
      and s.engagement_version is not null
      and s.trial_end is not null
      and s.arret_demande_le is null
      and not s.cancel_at_period_end
      and s.cancel_at is null
  loop
    v_first := (r.trial_end at time zone 'Europe/Paris')::date;
    select * into v_dates from app.subscription_term_dates(v_first, v_today);
    continue when v_today < v_dates.rappel or v_today > v_dates.date_limite;
    continue when exists (
      select 1 from public.notifications n
      where n.type = 'abonnement_reconduction'
        and n.data->>'subscription_id' = r.id::text
        and n.data->>'echeance' = v_dates.echeance::text
    );
    perform app.notify(r.user_id, 'abonnement_reconduction', jsonb_build_object(
      'subscription_id', r.id,
      'formule', r.nom,
      'periodicite', 'mensuel',
      'montant_centimes', r.prix_suivant,
      'echeance', v_dates.echeance,
      'date_limite', v_dates.date_limite
    ));
  end loop;
end;
$$;

create or replace function app.monthly_revenue_cents(p_monthly_cents integer, p_periodicite text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_periodicite = 'annuel' then p_monthly_cents * 11 / 12 else p_monthly_cents end
$$;
