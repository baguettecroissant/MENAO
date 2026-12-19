-- Fiche artisan et recherche de l'espace commercial (F-325, ADR 0511).
-- - « Mes artisans » : les artisans rattachés au conseiller, avec ce qui demande son attention.
-- - Fiche d'un artisan : état, abonnement, activité en repères (aucun chiffre détaillé, rien sur
--   les clients ni les montants), parcours, primes, historique.
-- - Recherche : une seule case pour ses artisans, ses inscriptions préparées, ses prospects
--   (comptes rendus compris), ses contacts chauds et la base des entreprises ; fautes et accents
--   tolérés (pg_trgm), aussi par téléphone ou SIRET.

create extension if not exists pg_trgm with schema extensions;

-- Texte replié pour la recherche : minuscules, sans accents, apostrophes et tirets en espaces.
create function app.search_fold(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(translate(coalesce(p, ''),
    'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿŒœÆæ’''-',
    'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOoooooUUUUuuuuYyyOoAa   '))
$$;

revoke execute on function app.search_fold(text) from public, anon, authenticated;

create index prospects_search_nom_trgm on public.prospects
  using gin (app.search_fold(coalesce(enseigne, '') || ' ' || denomination) extensions.gin_trgm_ops);

-- Ce qui demande l'attention du conseiller pour un de ses artisans (null : rien). « Invisible » :
-- il manque une étape d'activation que l'artisan peut faire ; un masquage décidé par MENAO (comptes
-- de démonstration) n'est pas de son ressort et ne compte pas.
create function app.commercial_artisan_attention(p_artisan uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when a.status = 'brouillon' then 'bloque'
    when a.status = 'en_verification' then 'verification'
    when a.status = 'valide' and cardinality(app.activation_missing_steps(a.id)) > 0 then 'invisible'
    when s.status = 'past_due' then 'impaye'
    when s.status = 'trialing' and s.trial_end <= now() + interval '14 days' then 'fin_essai'
    when a.status = 'valide' and coalesce(u.last_sign_in_at, a.created_at) < now() - interval '21 days'
      then 'calme'
  end
  from public.artisans a
  left join auth.users u on u.id = a.user_id
  left join lateral (
    select x.status, x.trial_end from public.subscriptions x
    where x.artisan_id = a.id order by x.created_at desc limit 1
  ) s on true
  where a.id = p_artisan
$$;

revoke execute on function app.commercial_artisan_attention(uuid) from public, anon, authenticated;

create function public.commercial_my_artisans()
returns table (
  id uuid,
  nom text,
  metier text,
  commune text,
  status public.artisan_status,
  visible boolean,
  plan_code text,
  sub_status text,
  trial_end timestamptz,
  first_paid_at timestamptz,
  attention text,
  signed_up_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  return query
  select a.id, coalesce(a.nom_commercial, a.raison_sociale), tr.label, a.adresse_commune, a.status,
    a.status = 'valide' and cardinality(app.activation_missing_steps(a.id)) = 0, s.plan_code, s.status, s.trial_end,
    s.first_paid_at, app.commercial_artisan_attention(a.id), ca.created_at
  from public.commercial_attributions ca
  join public.artisans a on a.id = ca.artisan_id
  left join lateral (
    select x.plan_code, x.status, x.trial_end, x.first_paid_at from public.subscriptions x
    where x.artisan_id = a.id order by x.created_at desc limit 1
  ) s on true
  left join lateral (
    select t.label from public.artisan_trades atr
    join public.trades t on t.code = atr.trade_code
    where atr.artisan_id = a.id order by atr.created_at limit 1
  ) tr on true
  where ca.commercial_id = v_me
  order by ca.created_at desc
  limit 1000;
end;
$$;

revoke execute on function public.commercial_my_artisans() from public, anon;
grant execute on function public.commercial_my_artisans() to authenticated;

-- Fiche d'un artisan rattaché au conseiller ; null s'il ne l'est pas.
create function public.commercial_artisan(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_a public.artisans;
  v_attr public.commercial_attributions;
  v_prospect uuid;
  v_requests int;
  v_waiting int;
  v_result jsonb;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  select ca.* into v_attr from public.commercial_attributions ca
  where ca.artisan_id = p_id and ca.commercial_id = v_me;
  if v_attr.artisan_id is null then
    return null;
  end if;
  select a.* into v_a from public.artisans a where a.id = p_id;

  -- Le prospect de la même entreprise (le sien d'abord) : comptes rendus et visites.
  select p.id into v_prospect
  from public.prospects p
  left join public.prospect_follows f on f.prospect_id = p.id and f.commercial_id = v_me
  where p.siret = v_a.siret or left(p.siret, 9) = v_a.siren
  order by (f.prospect_id is not null) desc, (p.siret = v_a.siret) desc
  limit 1;

  -- Activité : seulement des repères, calculés ici ; aucun chiffre ne sort.
  select count(*) filter (where r.created_at > now() - interval '30 days'),
    count(*) filter (where r.status = 'envoyee' and r.responded_at is null
      and (r.expires_at is null or r.expires_at > now()))
  into v_requests, v_waiting
  from public.requests r
  where r.artisan_id = p_id;

  select jsonb_build_object(
    'id', v_a.id,
    'nom', coalesce(v_a.nom_commercial, v_a.raison_sociale),
    'raison_sociale', v_a.raison_sociale,
    'siret', v_a.siret,
    'metier', (
      select t.label from public.artisan_trades atr join public.trades t on t.code = atr.trade_code
      where atr.artisan_id = v_a.id order by atr.created_at limit 1
    ),
    'commune', v_a.adresse_commune,
    'code_postal', v_a.adresse_code_postal,
    'status', v_a.status,
    'visible', v_a.status = 'valide' and cardinality(app.activation_missing_steps(v_a.id)) = 0,
    'missing', case
      when v_a.status = 'brouillon' then to_jsonb(app.onboarding_missing_steps(v_a.id))
      when v_a.status = 'valide' then to_jsonb(app.activation_missing_steps(v_a.id))
      else '[]'::jsonb end,
    'attention', app.commercial_artisan_attention(v_a.id),
    'slug', case when v_a.status = 'valide' and app.artisan_is_visible(v_a.id) then v_a.slug end,
    'first_name', pr.first_name,
    'last_name', pr.last_name,
    'phone', pr.phone,
    'zone', case when v_a.base_label is not null
      then jsonb_build_object('label', v_a.base_label, 'radius_km', v_a.radius_km) end,
    'creation_year', extract(year from v_a.date_creation_entreprise)::int,
    'prospect_id', v_prospect,
    'subscription', (
      select jsonb_build_object('plan_code', s.plan_code, 'status', s.status, 'trial_end', s.trial_end,
        'first_paid_at', s.first_paid_at, 'cancel_at', coalesce(s.cancel_at, s.arret_effet_le::timestamptz))
      from public.subscriptions s where s.artisan_id = v_a.id order by s.created_at desc limit 1
    ),
    'activity', jsonb_build_object(
      'demandes', case when v_requests = 0 then 'aucune' when v_requests < 3 then 'quelques'
        else 'regulieres' end,
      'reponses', case when v_waiting > 0 then 'en_attente'
        when exists (select 1 from public.requests r where r.artisan_id = v_a.id) then 'a_jour' end,
      'devis', case
        when exists (select 1 from public.quotes q where q.artisan_id = v_a.id
          and q.sent_at > now() - interval '30 days') then 'ce_mois'
        when exists (select 1 from public.quotes q where q.artisan_id = v_a.id and q.sent_at is not null)
          then 'avant'
        else 'jamais' end,
      'last_seen', (u.last_sign_in_at at time zone 'Europe/Paris')::date
    ),
    'journey', jsonb_build_object(
      'first_visit_at', (
        select min(x.at) from (
          select st.visited_at as at from public.commercial_tour_stops st
          join public.commercial_tours tt on tt.id = st.tour_id
          where st.prospect_id = v_prospect and tt.commercial_id = v_me and st.visited_at is not null
          union all
          select rp.created_at from public.prospect_reports rp
          where rp.prospect_id = v_prospect and rp.commercial_id = v_me
        ) x
      ),
      'prepared_at', (
        select min(ps.created_at) from public.prepared_signups ps
        where ps.commercial_id = v_me and ps.siret = v_a.siret
      ),
      'signed_up_at', v_attr.created_at,
      'submitted_at', v_a.submitted_at,
      'validated_at', (
        select min(l.created_at) from public.audit_logs l
        where l.action = 'artisan.valide' and l.target_id = v_a.id
      ),
      'first_paid_at', (select max(s.first_paid_at) from public.subscriptions s where s.artisan_id = v_a.id)
    ),
    'bonuses', coalesce((
      select jsonb_agg(jsonb_build_object('kind', b.kind, 'amount_cents', b.amount_cents,
        'status', b.status, 'validate_after', b.validate_after, 'paid_at', b.paid_at)
        order by b.created_at)
      from public.commercial_bonuses b
      where b.artisan_id = v_a.id and b.commercial_id = v_me and b.status <> 'annulee'
    ), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('at', hist.at, 'kind', hist.kind, 'text', hist.txt)
        order by hist.at desc)
      from (
        select rp.created_at as at, 'compte_rendu' as kind, rp.summary as txt
        from public.prospect_reports rp
        where rp.prospect_id = v_prospect and rp.commercial_id = v_me
        union all
        select st.visited_at, 'visite', st.outcome::text
        from public.commercial_tour_stops st
        join public.commercial_tours tt on tt.id = st.tour_id
        where st.prospect_id = v_prospect and tt.commercial_id = v_me and st.visited_at is not null
        union all
        select z.sent_at, 'alerte', split_part(z.subject, ':', 1)
        from public.commercial_alerts_sent z
        where z.commercial_id = v_me and z.subject like '%:' || v_a.id::text
        union all
        select v_attr.created_at, 'inscription', v_attr.via
        order by 1 desc
        limit 30
      ) hist
    ), '[]'::jsonb),
    'notes', (
      select f.notes from public.prospect_follows f
      where f.prospect_id = v_prospect and f.commercial_id = v_me
    )
  )
  into v_result
  from (select 1) one
  left join public.profiles pr on pr.user_id = v_a.user_id
  left join auth.users u on u.id = v_a.user_id;
  return v_result;
end;
$$;

revoke execute on function public.commercial_artisan(uuid) from public, anon;
grant execute on function public.commercial_artisan(uuid) to authenticated;

-- Recherche de l'espace commercial : résultats regroupés, 10 au plus par groupe (6 pour la base,
-- avec le nombre total jusqu'à 100).
create function public.commercial_search(p_q text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set pg_trgm.word_similarity_threshold = '0.5'
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_q text := btrim(app.search_fold(left(p_q, 100)));
  v_like text;
  v_digits text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
  v_phone text;
  v_result jsonb;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  if char_length(v_q) < 2 then
    return jsonb_build_object('artisans', '[]'::jsonb, 'prepared', '[]'::jsonb,
      'prospects', '[]'::jsonb, 'hot', '[]'::jsonb, 'base', '[]'::jsonb, 'base_count', 0);
  end if;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  -- Numéro : 6 chiffres au moins, comparés sans l'indicatif (0612… = +33612…).
  v_phone := case when char_length(v_digits) >= 6 then regexp_replace(v_digits, '^(33|0)', '') end;

  with my_artisans as (
    select a.id, coalesce(a.nom_commercial, a.raison_sociale) as nom, a.adresse_commune as commune,
      app.commercial_artisan_attention(a.id) as attention, a.status,
      extensions.word_similarity(v_q, app.search_fold(coalesce(a.nom_commercial, '') || ' ' || a.raison_sociale)) as score
    from public.commercial_attributions ca
    join public.artisans a on a.id = ca.artisan_id
    left join public.profiles pr on pr.user_id = a.user_id
    where ca.commercial_id = v_me
      and (
        app.search_fold(coalesce(a.nom_commercial, '') || ' ' || a.raison_sociale || ' '
          || coalesce(a.adresse_commune, '') || ' ' || coalesce(pr.first_name, '') || ' '
          || coalesce(pr.last_name, '')) like v_like
        or v_q operator(extensions.<%) app.search_fold(coalesce(a.nom_commercial, '') || ' ' || a.raison_sociale)
        or (char_length(v_digits) >= 9 and a.siret like v_digits || '%')
        or (v_phone is not null and regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g') like '%' || v_phone || '%')
      )
    order by score desc, nom
    limit 10
  ),
  prepared as (
    select ps.id, coalesce(ps.company_name, ps.siret) as nom, ps.first_name, ps.created_at,
      ps.opened_at is not null as opened, ps.expires_at < now() as expired
    from public.prepared_signups ps
    where ps.commercial_id = v_me and ps.converted_at is null
      and (
        app.search_fold(coalesce(ps.company_name, '') || ' ' || coalesce(ps.first_name, '') || ' '
          || coalesce(ps.last_name, '')) like v_like
        or v_q operator(extensions.<%) app.search_fold(coalesce(ps.company_name, ''))
        or (char_length(v_digits) >= 9 and ps.siret like v_digits || '%')
        or (v_phone is not null and regexp_replace(coalesce(ps.phone, ''), '\D', '', 'g') like '%' || v_phone || '%')
      )
    order by ps.created_at desc
    limit 5
  ),
  mine as (
    select p.id, coalesce(p.enseigne, p.denomination) as nom, p.commune, f.status, f.next_action_at,
      (
        select rp.summary from public.prospect_reports rp
        where rp.prospect_id = p.id and rp.commercial_id = v_me
          and app.search_fold(rp.summary) like v_like
        order by rp.created_at desc limit 1
      ) as report,
      extensions.word_similarity(v_q, app.search_fold(coalesce(p.enseigne, '') || ' ' || p.denomination)) as score
    from public.prospect_follows f
    join public.prospects p on p.id = f.prospect_id
    where f.commercial_id = v_me
      and (
        app.search_fold(coalesce(p.enseigne, '') || ' ' || p.denomination || ' ' || coalesce(p.commune, '')
          || ' ' || coalesce(f.notes, '')) like v_like
        or v_q operator(extensions.<%) app.search_fold(coalesce(p.enseigne, '') || ' ' || p.denomination)
        or (char_length(v_digits) >= 9 and p.siret like v_digits || '%')
        or (v_phone is not null and regexp_replace(coalesce(f.phone, ''), '\D', '', 'g') like '%' || v_phone || '%')
        or exists (
          select 1 from public.prospect_reports rp
          where rp.prospect_id = p.id and rp.commercial_id = v_me and app.search_fold(rp.summary) like v_like
        )
      )
    order by score desc, nom
    limit 10
  ),
  hot as (
    select h.id, h.company as nom, h.city as commune, h.trade
    from public.commercial_hot_contacts h
    where h.claimed_by = v_me and h.done_at is null
      and (
        app.search_fold(coalesce(h.company, '') || ' ' || coalesce(h.city, '') || ' '
          || coalesce(h.first_name, '')) like v_like
        or (v_phone is not null and regexp_replace(coalesce(h.phone, ''), '\D', '', 'g') like '%' || v_phone || '%')
      )
    order by h.claimed_at desc
    limit 5
  ),
  base_hits as (
    -- Le nom par l'index de trigrammes ; la commune, le code postal et le SIRET à part.
    select p.id from public.prospects p
    where v_q operator(extensions.<%) app.search_fold(coalesce(p.enseigne, '') || ' ' || p.denomination)
    union
    select p.id from public.prospects p
    where char_length(v_q) >= 3 and app.search_fold(p.commune) = v_q
    union
    select p.id from public.prospects p
    where v_digits = btrim(p_q) and char_length(v_digits) between 2 and 5 and p.code_postal like v_digits || '%'
    union
    select p.id from public.prospects p
    where char_length(v_digits) >= 9 and v_digits = regexp_replace(btrim(p_q), '\s', '', 'g')
      and p.siret like v_digits || '%'
  ),
  base as (
    select p.id, coalesce(p.enseigne, p.denomination) as nom, p.commune, p.code_postal,
      f.commercial_id is not null as taken,
      extensions.word_similarity(v_q, app.search_fold(coalesce(p.enseigne, '') || ' ' || p.denomination)) as score
    from base_hits b
    join public.prospects p on p.id = b.id
    left join public.prospect_follows f on f.prospect_id = p.id
    where f.commercial_id is distinct from v_me
      and not exists (select 1 from public.prospect_opt_outs o where o.siren = left(p.siret, 9))
  )
  select jsonb_build_object(
    'artisans', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'commune', x.commune,
      'attention', x.attention, 'status', x.status)) from my_artisans x), '[]'::jsonb),
    'prepared', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'first_name', x.first_name,
      'created_at', x.created_at, 'opened', x.opened, 'expired', x.expired)) from prepared x), '[]'::jsonb),
    'prospects', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'commune', x.commune,
      'status', x.status, 'next_action_at', x.next_action_at, 'report', x.report)) from mine x), '[]'::jsonb),
    'hot', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'commune', x.commune,
      'trade', x.trade)) from hot x), '[]'::jsonb),
    'base', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'commune', x.commune,
      'code_postal', x.code_postal, 'taken', x.taken))
      from (select * from base order by score desc, nom limit 6) x), '[]'::jsonb),
    'base_count', (select count(*) from (select 1 from base limit 100) c)
  )
  into v_result;
  return v_result;
end;
$$;

revoke execute on function public.commercial_search(text) from public, anon;
grant execute on function public.commercial_search(text) to authenticated;
