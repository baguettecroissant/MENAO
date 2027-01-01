-- Appel de confirmation d'une visite (F-508, ADR 0667) : l'artisan touche « Faire appeler », son
-- assistante téléphone au client et note sa réponse dans l'agenda (formule Ultimate, `rappels` =
-- « appel »). Un appel par geste de l'artisan, un seul à la fois ; aucun ne part tout seul.
-- Écriture par le serveur seulement ; lecture par le patron et les chefs d'équipe.

create table public.visit_calls (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  requested_by uuid references auth.users (id) on delete set null,
  -- Numéro appelé, effacé après sept jours : il sert à reconnaître un client qui rappelle.
  phone text check (phone ~ '^\+33[1-9][0-9]{8}$'),
  status text not null default 'lance'
    check (status in ('lance', 'repondu', 'repondeur', 'sans_reponse', 'echec')),
  answer text check (answer in ('confirme', 'a_decaler', 'autre')),
  note text check (char_length(note) <= 200),
  seconds integer check (seconds >= 0),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index visit_calls_appointment_idx on public.visit_calls (appointment_id, created_at desc);
create index visit_calls_artisan_idx on public.visit_calls (artisan_id, created_at desc);
create index visit_calls_phone_idx on public.visit_calls (phone, created_at desc) where phone is not null;
alter table public.visit_calls enable row level security;
revoke all on public.visit_calls from anon, authenticated;
-- Le numéro et l'auteur ne sortent pas de la base.
grant select (id, artisan_id, appointment_id, status, answer, note, created_at, ended_at)
  on public.visit_calls to authenticated;
create policy "visit_calls : lecture par le patron et les chefs"
  on public.visit_calls for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()));

-- Un client qui ne veut plus être appelé par cette entreprise : empreinte du numéro seulement.
create table public.visit_call_refusals (
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  phone_hash text not null check (phone_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key (artisan_id, phone_hash)
);
alter table public.visit_call_refusals enable row level security;
revoke all on public.visit_call_refusals from anon, authenticated;
create policy "visit_call_refusals : lecture par l'équipe MENAO"
  on public.visit_call_refusals for select to authenticated
  using ((select app.is_staff()));
grant select on public.visit_call_refusals to authenticated;

create function app.visit_call_hash(p_artisan uuid, p_phone text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_artisan::text || ':' || p_phone, 'sha256'), 'hex')
$$;

-- Numéro du client d'un chantier : sa demande MENAO, sinon le carnet de l'artisan.
create function app.chantier_client_phone(p_chantier uuid) returns text
language sql stable security definer set search_path = '' as $$
  select regexp_replace(regexp_replace(coalesce(r.contact_phone, cl.phone), '[^0-9+]', '', 'g'), '^0', '+33')
  from public.chantiers c
  left join public.requests r on r.id = c.request_id
  left join public.clients cl on cl.id = c.client_id
  where c.id = p_chantier
$$;

-- Appels et SMS du mois partagent le même compteur : « Appel et SMS · 300 par mois ».
create or replace function app.artisan_sms_used(p_artisan_id uuid, p_at timestamptz default now())
returns integer
language sql stable security definer set search_path = '' as $$
  select (
    select count(*)::int from public.notifications n
    where n.channel = 'sms'
      and n.data ->> 'artisan_id' = p_artisan_id::text
      and n.status in ('a_envoyer', 'en_cours', 'envoyee')
      and n.created_at >= (app.paris_month(p_at)::timestamp at time zone 'Europe/Paris')
  ) + (
    select count(*)::int from public.secretary_sms m
    where m.artisan_id = p_artisan_id
      and m.status <> 'echec'
      and m.created_at >= (app.paris_month(p_at)::timestamp at time zone 'Europe/Paris')
  ) + (
    select count(*)::int from public.visit_calls v
    where v.artisan_id = p_artisan_id
      and v.status <> 'echec'
      and v.created_at >= (app.paris_month(p_at)::timestamp at time zone 'Europe/Paris')
  )
$$;

-- Le droit de la formule, pour montrer le bouton et le compteur commun.
create or replace function public.my_client_reminders() returns jsonb
language sql stable security definer set search_path = '' as $$
  with a as (select app.my_manager_artisan_id() as id),
  g as (select a.id, app.artisan_agents(a.id) as agents from a where a.id is not null)
  select jsonb_build_object(
    'inclus', coalesce(g.agents -> 'agents' ->> 'rappels', 'non') <> 'non',
    'appels_inclus', coalesce(g.agents -> 'agents' ->> 'rappels', 'non') = 'appel',
    'sms_inclus', coalesce((g.agents -> 'agents' ->> 'sms_mois')::int, 0),
    'sms_utilises', app.artisan_sms_used(g.id),
    'rdv', coalesce(s.rdv, true),
    'demarrage', coalesce(s.demarrage, true),
    'acompte', coalesce(s.acompte, false),
    'avis', coalesce(s.avis, false)
  )
  from g
  left join public.client_reminder_settings s on s.artisan_id = g.id
$$;

-- ---------------------------------------------------------------------------
-- Lancer : tout est vérifié ici, puis l'appel est réservé
-- ---------------------------------------------------------------------------
create function public.visit_call_start(
  p_artisan_id uuid, p_user_id uuid, p_appointment_id uuid, p_now timestamptz default now()
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  c public.chantiers;
  v_agents jsonb := app.artisan_agents(p_artisan_id) -> 'agents';
  v_paris timestamp := p_now at time zone 'Europe/Paris';
  v_phone text;
  v_number public.secretary_numbers;
  v_id uuid;
begin
  if coalesce(v_agents ->> 'rappels', 'non') <> 'appel'
    or not exists (select 1 from public.artisans x where x.id = p_artisan_id and x.status = 'valide') then
    return jsonb_build_object('statut', 'non_inclus');
  end if;
  select ap.* into a from public.appointments ap join public.chantiers ch on ch.id = ap.chantier_id
  where ap.id = p_appointment_id and ch.artisan_id = p_artisan_id;
  if not found then
    return jsonb_build_object('statut', 'indisponible');
  end if;
  select * into c from public.chantiers where id = a.chantier_id;
  if a.status <> 'planifie' or a.starts_at <= p_now or c.status in ('annule', 'cloture', 'en_litige') then
    return jsonb_build_object('statut', 'passe');
  end if;
  if a.starts_at > p_now + interval '7 days' then
    return jsonb_build_object('statut', 'trop_tot');
  end if;
  -- De 9 h à 19 h, jamais le dimanche ni un jour férié.
  if v_paris::time < time '09:00' or v_paris::time >= time '19:00'
    or extract(isodow from v_paris) = 7 or app.is_french_public_holiday(v_paris::date) then
    return jsonb_build_object('statut', 'heure');
  end if;
  v_phone := app.chantier_client_phone(c.id);
  if v_phone is null or v_phone !~ '^\+33[1-9][0-9]{8}$' then
    return jsonb_build_object('statut', 'sans_numero');
  end if;
  if exists (select 1 from public.visit_call_refusals r
    where r.artisan_id = p_artisan_id and r.phone_hash = app.visit_call_hash(p_artisan_id, v_phone)) then
    return jsonb_build_object('statut', 'refuse');
  end if;

  -- Un appel à la fois par entreprise.
  perform pg_advisory_xact_lock(hashtextextended('appel-visite:' || p_artisan_id::text, 0));
  if exists (select 1 from public.visit_calls v
    where v.artisan_id = p_artisan_id and v.status = 'lance' and v.created_at > p_now - interval '6 minutes') then
    return jsonb_build_object('statut', 'en_cours');
  end if;
  -- Deux appels aboutis ou tentés par jour et par visite, pas davantage.
  if (select count(*) from public.visit_calls v
      where v.appointment_id = a.id and v.status <> 'echec' and v.created_at > p_now - interval '20 hours') >= 2 then
    return jsonb_build_object('statut', 'trop');
  end if;
  if app.artisan_sms_used(p_artisan_id, p_now) >= coalesce((v_agents ->> 'sms_mois')::int, 0) then
    return jsonb_build_object('statut', 'quota');
  end if;
  select * into v_number from public.secretary_numbers where e164 = app.secretary_target_number(p_artisan_id);
  if not found or v_number.vapi_phone_number_id is null then
    return jsonb_build_object('statut', 'indisponible');
  end if;

  insert into public.visit_calls (artisan_id, appointment_id, requested_by, phone, created_at)
  values (p_artisan_id, a.id, p_user_id, v_phone, p_now)
  returning id into v_id;
  return (
    select jsonb_build_object(
      'statut', 'ok', 'id', v_id, 'telephone', v_phone, 'debut', a.starts_at,
      'vapi_phone_number_id', v_number.vapi_phone_number_id,
      'entreprise', coalesce(s.display_name, x.nom_commercial, x.raison_sociale),
      'nom_prononce', s.spoken_name,
      'voix', coalesce(s.voice, 'claire'))
    from public.artisans x left join public.secretary_settings s on s.artisan_id = x.id
    where x.id = p_artisan_id
  );
end;
$$;

-- La réponse du client, au même endroit que celle du rappel écrit (F-333).
create function public.visit_call_answer(p_id uuid, p_answer text, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v public.visit_calls;
  a public.appointments;
  c public.chantiers;
begin
  select * into v from public.visit_calls where id = p_id and status = 'lance' for update;
  if not found or p_answer not in ('confirme', 'a_decaler', 'autre') then
    return false;
  end if;
  update public.visit_calls set answer = p_answer, note = nullif(left(btrim(coalesce(p_note, '')), 200), '')
  where id = p_id;
  select * into a from public.appointments where id = v.appointment_id for update;
  select * into c from public.chantiers where id = a.chantier_id;
  if p_answer = 'autre' or a.status <> 'planifie' or c.status in ('annule', 'cloture', 'en_litige')
    or a.client_confirmation is not distinct from p_answer then
    return true;
  end if;
  update public.appointments set client_confirmation = p_answer, client_confirmed_at = now() where id = a.id;
  if p_answer = 'a_decaler' then
    perform app.notify(ar.user_id, 'rdv_a_decaler', jsonb_build_object(
      'chantier_id', c.id, 'titre', c.title, 'client', cp.first_name, 'rendez_vous', a.starts_at))
    from public.artisans ar
    left join public.profiles cp on cp.user_id = c.particulier_id
    where ar.id = c.artisan_id;
  end if;
  return true;
end;
$$;

create function public.visit_call_refuse(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.visit_call_refusals (artisan_id, phone_hash)
  select v.artisan_id, app.visit_call_hash(v.artisan_id, v.phone)
  from public.visit_calls v where v.id = p_id and v.phone is not null
  on conflict do nothing
$$;

create function public.visit_call_finish(p_id uuid, p_status text, p_seconds integer default null) returns void
language sql security definer set search_path = '' as $$
  update public.visit_calls
  -- Une réponse notée l'emporte sur la raison de fin.
  set status = case when answer is not null then 'repondu' else p_status end,
    seconds = greatest(p_seconds, 0), ended_at = now()
  where id = p_id and status = 'lance' and p_status in ('repondu', 'repondeur', 'sans_reponse', 'echec')
$$;

-- Numéros effacés après sept jours, appels après douze mois.
create function app.purge_visit_calls() returns void
language sql security definer set search_path = '' as $$
  update public.visit_calls set phone = null where phone is not null and created_at < now() - interval '7 days';
  delete from public.visit_calls where created_at < now() - interval '12 months';
$$;
select cron.schedule('menao-purge-appels-visite', '59 3 * * *', 'select app.purge_visit_calls()');

-- ---------------------------------------------------------------------------
-- Le client qui rappelle
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.voice_secretary_resolve(p_called text, p_forwarded text, p_caller text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_number public.secretary_numbers;
  v_artisan uuid;
  v_via text;
  v_settings public.secretary_settings;
  v_caller text := btrim(coalesce(p_caller, ''));
  v_caller_menao boolean;
begin
  select * into v_number from public.secretary_numbers
  where e164 = btrim(coalesce(p_called, '')) and active;
  if not found then
    return jsonb_build_object('statut', 'numero_inconnu');
  end if;
  v_caller_menao := exists (select 1 from public.secretary_numbers n where n.e164 = v_caller and n.active);

  if coalesce(p_forwarded, '') ~ '^\+[1-9][0-9]{7,14}$' then
    select s.artisan_id into v_artisan from public.secretary_settings s where s.forward_line = p_forwarded;
    if v_artisan is not null then
      v_via := 'renvoi';
      update public.secretary_settings set line_verified_at = now() where artisan_id = v_artisan;
    end if;
  end if;
  if v_artisan is null and v_number.kind = 'dedie' and v_number.artisan_id is not null then
    v_artisan := v_number.artisan_id;
    v_via := 'dedie';
  end if;
  -- Un client appelé il y a moins de sept jours pour sa visite rappelle le numéro partagé (F-508) :
  -- la secrétaire de cet artisan lui répond.
  if v_artisan is null and v_caller <> '' then
    select v.artisan_id into v_artisan from public.visit_calls v
    where v.phone = v_caller and v.status <> 'echec' and v.created_at > now() - interval '7 days'
    order by v.created_at desc limit 1;
    if v_artisan is not null then
      v_via := 'rappel';
    end if;
  end if;

  if v_artisan is not null and exists (
    select 1 from public.secretary_transfers t
    where t.artisan_id = v_artisan and t.status = 'lance'
      and t.launched_at > now() - interval '90 seconds'
      and (v_caller_menao or (v_caller <> '' and t.caller_phone = v_caller))
  ) then
    return jsonb_build_object('statut', 'transfert_retour');
  end if;
  -- Numéro dédié : l'opérateur ne transmet pas toujours la ligne d'origine. L'appel de vérification,
  -- parti il y a moins de cinq minutes et revenu d'un numéro MENAO, prouve le renvoi (F-424).
  if v_via = 'dedie' and v_caller_menao and exists (
    select 1 from public.secretary_line_checks l
    where l.artisan_id = v_artisan and l.created_at > now() - interval '5 minutes'
  ) then
    update public.secretary_settings set line_verified_at = now()
    where artisan_id = v_artisan and forward_line is not null;
    return jsonb_build_object('statut', 'verification');
  end if;
  if v_via = 'renvoi' and v_caller_menao then
    return jsonb_build_object('statut', 'verification');
  end if;
  if v_artisan is null then
    return jsonb_build_object('statut', 'non_attribue');
  end if;

  if not app.secretary_line_included(v_artisan) then
    return jsonb_build_object('statut', 'non_inclus', 'artisan_id', v_artisan);
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = v_artisan;
  if found and v_settings.paused then
    return jsonb_build_object('statut', 'pause', 'artisan_id', v_artisan);
  end if;

  return jsonb_build_object(
    'statut', 'ok',
    'artisan_id', v_artisan,
    'via', v_via,
    'contexte', public.voice_secretary_context(v_artisan)
  );
end;
$function$;

revoke execute on function app.visit_call_hash(uuid, text) from public, anon, authenticated;
revoke execute on function app.chantier_client_phone(uuid) from public, anon, authenticated;
revoke execute on function app.purge_visit_calls() from public, anon, authenticated;
revoke execute on function public.visit_call_start(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.visit_call_answer(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.visit_call_refuse(uuid) from public, anon, authenticated;
revoke execute on function public.visit_call_finish(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.visit_call_start(uuid, uuid, uuid, timestamptz) to service_role;
grant execute on function public.visit_call_answer(uuid, text, text) to service_role;
grant execute on function public.visit_call_refuse(uuid) to service_role;
grant execute on function public.visit_call_finish(uuid, text, integer) to service_role;
