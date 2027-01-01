-- Espace des conseillers V3 (F-514, ADR 0673) : la suite d'un appel se note sans rendez-vous ni
-- tournée. Mêmes règles que la suite d'une visite.
create function public.commercial_contact_outcome(
  p_prospect uuid,
  p_outcome public.tour_outcome,
  p_next_action_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.require_commercial();
begin
  perform app.check_visit_outcome(p_outcome, p_next_action_at);
  if not exists (select 1 from public.prospects p where p.id = p_prospect) then
    raise exception 'Artisan introuvable.' using errcode = 'P0002';
  end if;
  perform app.apply_visit_outcome(v_me, p_prospect, p_outcome, p_next_action_at);
end;
$$;
revoke execute on function public.commercial_contact_outcome(uuid, public.tour_outcome, timestamptz) from public, anon;
grant execute on function public.commercial_contact_outcome(uuid, public.tour_outcome, timestamptz) to authenticated;

-- Classement de la semaine en cours (F-514) : les mêmes personnes que le classement du mois, et sous
-- le même réglage. Des nombres d'artisans validés, rien d'autre.
create or replace function public.commercial_pace()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_week date := date_trunc('week', v_today)::date;
  v_settings public.launch_settings;
  v_commercial public.commercials;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  select * into v_settings from public.launch_settings;
  select * into v_commercial from public.commercials where id = v_me;
  return jsonb_build_object(
    'today', v_today,
    'settings', app.pace_settings_json(v_settings),
    'me', jsonb_build_object(
      'debut', app.commercial_start(v_commercial.created_at),
      'rythme_semaine', v_commercial.rythme_semaine,
      'weeks', app.pace_weeks(v_me, v_week),
      'en_verification', (
        select count(*) from public.commercial_attributions ca
        join public.artisans a on a.id = ca.artisan_id
        where ca.commercial_id = v_me and a.status = 'en_verification'
      )
    ),
    'equipe', jsonb_build_object(
      'valides', (select count(*) from app.launch_artisans() l where l.valide_le is not null)
    ),
    'classement', case when v_settings.classement_visible then (
      select coalesce(jsonb_agg(jsonb_build_object(
          'nom', app.short_person_name(r.nom), 'moi', r.id = v_me,
          'valides', r.valides, 'semaines', r.semaines
        ) order by r.nom), '[]'::jsonb)
      from (
        select c.id, c.nom,
          count(distinct w.semaine) as semaines,
          coalesce(sum(v.valides), 0) as valides
        from public.commercials c
        cross join lateral (
          select (v_week - 7 * g)::date as semaine from generate_series(1, 4) as g
        ) w
        left join app.pace_validations() v on v.commercial_id = c.id and v.semaine = w.semaine
        where c.status = 'actif' and (c.id = v_me or not c.compte_essai)
          and w.semaine >= date_trunc('week', app.commercial_start(c.created_at))::date
        group by c.id, c.nom
      ) r
    ) end,
    'equipe_semaine', case when v_settings.classement_visible then (
      select coalesce(jsonb_agg(jsonb_build_object(
          'nom', app.short_person_name(c.nom), 'moi', c.id = v_me,
          'valides', coalesce(v.valides, 0),
          'objectif', app.pace_objective(app.commercial_start(c.created_at), c.rythme_semaine, v_week)
        ) order by c.nom), '[]'::jsonb)
      from public.commercials c
      left join app.pace_validations() v on v.commercial_id = c.id and v.semaine = v_week
      where c.status = 'actif' and (c.id = v_me or not c.compte_essai)
    ) end
  );
end;
$$;

-- Alertes du téléphone : « présentation ouverte » et « nouveau mot » se coupent aussi une par une.
create or replace function public.set_push_preference(p_type text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Connexion requise.' using errcode = '42501';
  end if;
  if p_type is null or p_type not in ('conseiller_prime', 'conseiller_relance', 'conseiller_fin_essai', 'conseiller_lien',
       'conseiller_livret', 'conseiller_mot')
     or p_on is null then
    raise exception 'Préférence inconnue.' using errcode = '22023';
  end if;
  update public.profiles p
  set notification_preferences = jsonb_set(
    case when jsonb_typeof(p.notification_preferences -> 'push') = 'object'
      then p.notification_preferences
      else p.notification_preferences || '{"push": {}}'::jsonb end,
    array['push', p_type], to_jsonb(p_on))
  where p.user_id = v_user;
end;
$$;
