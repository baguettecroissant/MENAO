-- Suivi des pilotes de la secrétaire, lot 5 (F-278, ADR 0474).
--
-- Rubrique « Secrétaire » du back-office : par artisan qui a une ligne de secrétaire (ligne
-- renvoyée, numéro dédié ou vrai appel reçu ces 30 derniers jours), l'état de la ligne et des
-- compteurs. Uniquement des nombres et des états : aucun numéro de téléphone, aucun nom
-- d'appelant, aucun résumé ni conversation (règle 11). Réservé à l'équipe MENAO (admin avec double
-- authentification, support). Aucune table nouvelle : lecture des tables des lots 1 à 4.

create function public.admin_secretary_pilots()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', (now() at time zone 'Europe/Paris'))::date;
  v_month_start timestamptz := v_month::timestamp at time zone 'Europe/Paris';
  v_week timestamptz := now() - interval '7 days';
  v_recent timestamptz := now() - interval '30 days';
begin
  perform app.require_staff();
  return coalesce((
    with pilots as (
      select a.id as artisan_id,
        coalesce(s.display_name, a.nom_commercial, a.raison_sociale) as entreprise,
        s.forward_line is not null as ligne_branchee,
        s.forward_mode as mode_renvoi,
        s.line_verified_at as verifiee_le,
        coalesce(s.paused, false) as en_pause
      from public.artisans a
      left join public.secretary_settings s on s.artisan_id = a.id
      where s.forward_line is not null
        or exists (select 1 from public.secretary_numbers n
                   where n.artisan_id = a.id and n.kind = 'dedie' and n.active)
        or exists (select 1 from public.secretary_calls c
                   where c.artisan_id = a.id and c.channel = 'telephone' and c.started_at >= v_recent)
    ),
    calls as (
      select c.artisan_id,
        count(*) filter (where c.started_at >= v_week)::integer as appels_7j,
        count(*)::integer as appels_30j,
        count(*) filter (where c.outcome = 'urgent')::integer as urgent,
        count(*) filter (where c.outcome = 'rendez_vous')::integer as rendez_vous,
        count(*) filter (where c.outcome = 'message')::integer as message,
        count(*) filter (where c.outcome = 'demarchage')::integer as demarchage,
        count(*) filter (where c.outcome = 'sans_suite')::integer as sans_suite
      from public.secretary_calls c
      where c.channel = 'telephone' and c.started_at >= v_recent
        and c.artisan_id in (select p.artisan_id from pilots p)
      group by c.artisan_id
    ),
    transfers as (
      select t.artisan_id,
        count(*) filter (where t.status = 'abouti')::integer as aboutis,
        count(*) filter (where t.status = 'echec')::integer as echecs
      from public.secretary_transfers t
      where t.created_at >= v_recent and t.artisan_id in (select p.artisan_id from pilots p)
      group by t.artisan_id
    ),
    sms as (
      select m.artisan_id,
        count(*) filter (where m.status = 'envoye')::integer as envoyes,
        count(*) filter (where m.status = 'echec')::integer as echecs
      from public.secretary_sms m
      where m.created_at >= v_month_start and m.artisan_id in (select p.artisan_id from pilots p)
      group by m.artisan_id
    ),
    voice as (
      select u.artisan_id, coalesce(sum(u.seconds), 0)::integer as secondes
      from public.voice_usage u
      where u.agent = 'secretaire' and u.month = v_month
        and u.artisan_id in (select p.artisan_id from pilots p)
      group by u.artisan_id
    )
    select jsonb_agg(jsonb_build_object(
        'artisan_id', p.artisan_id,
        'entreprise', p.entreprise,
        'ligne_branchee', p.ligne_branchee,
        'mode_renvoi', p.mode_renvoi,
        'verifiee_le', p.verifiee_le,
        'en_pause', p.en_pause,
        'appels_7j', coalesce(c.appels_7j, 0),
        'appels_30j', coalesce(c.appels_30j, 0),
        'issues', jsonb_build_object(
          'urgent', coalesce(c.urgent, 0),
          'rendez_vous', coalesce(c.rendez_vous, 0),
          'message', coalesce(c.message, 0),
          'demarchage', coalesce(c.demarchage, 0),
          'sans_suite', coalesce(c.sans_suite, 0)),
        'transferts_aboutis', coalesce(t.aboutis, 0),
        'transferts_echec', coalesce(t.echecs, 0),
        'sms_envoyes_mois', coalesce(m.envoyes, 0),
        'sms_echec_mois', coalesce(m.echecs, 0),
        'demarchages_30j', coalesce(c.demarchage, 0),
        'secondes_mois', coalesce(u.secondes, 0))
      order by coalesce(c.appels_30j, 0) desc, p.entreprise, p.artisan_id)
    from pilots p
    left join calls c on c.artisan_id = p.artisan_id
    left join transfers t on t.artisan_id = p.artisan_id
    left join sms m on m.artisan_id = p.artisan_id
    left join voice u on u.artisan_id = p.artisan_id
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_secretary_pilots() from public, anon;
grant execute on function public.admin_secretary_pilots() to authenticated;
