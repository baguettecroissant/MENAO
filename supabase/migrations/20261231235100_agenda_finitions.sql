-- Lot 6 de la refonte de l'espace artisan (F-333, ADR 0516) : agenda, couleurs franches et
-- finitions. Maquette validée le 20/12/2026 :
-- 1. couleurs franches (site et appli, sans changement en base) ;
-- 2. « Annuler la visite » depuis la fiche du rendez-vous de l'agenda : patron ou chef d'équipe,
--    motif en un toucher, client prévenu, journal du chantier (« visite_annulee ») ; le chantier
--    revient à « Rendez-vous à fixer » (état inchangé, plus de visite prévue) ;
-- 3. confirmation du client dans le rappel de la veille : lien court et non devinable
--    (/r/<code>), « Je confirme » ou « Je dois décaler », sans connexion ; la réponse s'affiche
--    sur la visite dans l'agenda et se remet à zéro quand l'heure change.

-- ---------------------------------------------------------------------------------------------
-- 1. Journal : visite annulée, sans changer l'état (même liste que packages/core)
-- ---------------------------------------------------------------------------------------------
insert into public.chantier_transitions (from_status, event, to_status)
select s, 'visite_annulee', s
from unnest(array['rdv_planifie', 'devis_envoye', 'devis_en_revision', 'devis_signe', 'acompte_paye',
  'planifie', 'en_cours', 'travaux_termines', 'reserves_a_lever', 'receptionne']::public.chantier_status[]) s;

-- ---------------------------------------------------------------------------------------------
-- 2. Réponse du client au rappel
-- ---------------------------------------------------------------------------------------------
alter table public.appointments
  add column client_confirmation text
    constraint appointments_client_confirmation_check
    check (client_confirmation in ('confirme', 'a_decaler')),
  add column client_confirmed_at timestamptz,
  add constraint appointments_client_confirmation_coherente
    check ((client_confirmation is null) = (client_confirmed_at is null));

-- Lien du rappel : code aléatoire de 16 caractères (96 bits), seule son empreinte est gardée.
-- Un lien par visite, remplacé à chaque rappel, effacé quand l'heure change ; il ne sert plus une
-- fois la visite commencée. Aucune lecture directe : tout passe par les fonctions ci-dessous.
create table public.appointment_confirmation_links (
  appointment_id uuid primary key references public.appointments (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.appointment_confirmation_links enable row level security;
revoke all on public.appointment_confirmation_links from anon, authenticated;

-- Heure changée : réponse, rappel et lien remis à zéro (un nouveau rappel repartira la veille).
create function app.reset_appointment_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.starts_at is distinct from old.starts_at then
    new.client_confirmation := null;
    new.client_confirmed_at := null;
    new.reminder_sent_at := null;
    delete from public.appointment_confirmation_links where appointment_id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function app.reset_appointment_confirmation() from public, anon, authenticated;
create trigger appointments_reset_confirmation before update of starts_at on public.appointments
  for each row execute function app.reset_appointment_confirmation();

/** Empreinte d'un code de lien de rappel ; null si le code n'a pas la bonne forme. */
create function app.visit_confirmation_hash(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_code ~ '^[A-Za-z0-9_-]{16}$'
    then encode(extensions.digest(p_code, 'sha256'), 'hex') end
$$;
revoke execute on function app.visit_confirmation_hash(text) from public, anon, authenticated;

-- F-18 « Rappels automatiques J-1 », repris : le rappel du client porte le lien de confirmation
-- (e-mail et SMS, packages/emails). Rien d'autre ne change.
create or replace function app.enqueue_appointment_reminders(p_now timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_count int := 0;
  v_code text;
  r record;
begin
  if extract(hour from (p_now at time zone 'Europe/Paris')) < 18 then
    return 0;
  end if;
  for r in
    update public.appointments a set reminder_sent_at = p_now
    from public.chantiers c
    where c.id = a.chantier_id
      and c.status = 'rdv_planifie'
      and a.status = 'planifie'
      and a.reminder_sent_at is null
      and (a.starts_at at time zone 'Europe/Paris')::date = v_today + 1
    returning a.id as appointment_id, a.chantier_id, a.starts_at, c.title, c.particulier_id,
      c.artisan_id, c.adresse, c.ville_nom, c.code_postal
  loop
    v_code := null;
    if r.particulier_id is not null then
      v_code := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_');
      insert into public.appointment_confirmation_links (appointment_id, token_hash, expires_at)
      values (r.appointment_id, app.visit_confirmation_hash(v_code), r.starts_at)
      on conflict (appointment_id) do update
        set token_hash = excluded.token_hash, expires_at = excluded.expires_at, created_at = now();
    end if;
    perform app.notify(r.particulier_id, 'rdv_rappel', jsonb_build_object(
      'destinataire', 'particulier',
      'chantier_id', r.chantier_id,
      'titre', r.title,
      'artisan', app.artisan_display_name(r.artisan_id),
      'rendez_vous', r.starts_at,
      'confirmation', v_code
    ));
    perform app.notify(a.user_id, 'rdv_rappel', jsonb_build_object(
      'destinataire', 'artisan',
      'chantier_id', r.chantier_id,
      'titre', r.title,
      'client', nullif(concat_ws(' ', cp.first_name, cp.last_name), ''),
      'adresse', coalesce(r.adresse, nullif(concat_ws(' ', r.code_postal, r.ville_nom), '')),
      'rendez_vous', r.starts_at
    ))
    from public.artisans a
    left join public.profiles cp on cp.user_id = r.particulier_id
    where a.id = r.artisan_id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.enqueue_appointment_reminders(timestamptz) from public, anon, authenticated;

/**
 * Page publique du lien (/r/<code>), sans connexion : le strict nécessaire (prénom de l'artisan ou
 * nom de l'entreprise, date et heure, commune) et la réponse déjà donnée ; null si le lien est
 * inconnu. « ouvert » : la réponse est encore possible (visite prévue, pas commencée).
 */
create function public.visit_confirmation(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'artisan', app.artisan_display_name(c.artisan_id),
    'rendez_vous', a.starts_at,
    'commune', c.ville_nom,
    'reponse', a.client_confirmation,
    'ouvert', a.status = 'planifie' and a.starts_at > now() and l.expires_at > now()
      and c.status not in ('annule', 'cloture', 'en_litige'),
    'annule', a.status = 'annule' or c.status = 'annule'
  )
  from public.appointment_confirmation_links l
  join public.appointments a on a.id = l.appointment_id
  join public.chantiers c on c.id = a.chantier_id
  where l.token_hash = app.visit_confirmation_hash(p_code)
$$;
revoke execute on function public.visit_confirmation(text) from public;
grant execute on function public.visit_confirmation(text) to anon, authenticated;

/**
 * Réponse du client au rappel : « confirme » ou « a_decaler ». Idempotente (la même réponse ne
 * change rien et ne prévient personne deux fois) ; « a_decaler » prévient l'artisan, qui propose
 * d'autres créneaux dans la messagerie. Refusée une fois la visite commencée ou annulée.
 */
create function public.answer_visit_confirmation(p_code text, p_answer text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.appointments;
  c public.chantiers;
  v_expires timestamptz;
begin
  if p_answer is null or p_answer not in ('confirme', 'a_decaler') then
    raise exception 'Réponse inconnue' using errcode = '22023';
  end if;
  select l.expires_at into v_expires from public.appointment_confirmation_links l
  where l.token_hash = app.visit_confirmation_hash(p_code);
  if not found then
    raise exception 'Lien introuvable' using errcode = '42501';
  end if;
  select ap.* into a from public.appointments ap
  join public.appointment_confirmation_links l on l.appointment_id = ap.id
  where l.token_hash = app.visit_confirmation_hash(p_code)
  for update of ap;
  select * into c from public.chantiers where id = a.chantier_id;
  if a.status <> 'planifie' or a.starts_at <= now() or v_expires <= now()
     or c.status in ('annule', 'cloture', 'en_litige') then
    raise exception 'Ce rendez-vous ne peut plus recevoir de réponse' using errcode = '22023';
  end if;
  if a.client_confirmation is not distinct from p_answer then
    return p_answer;
  end if;
  update public.appointments set client_confirmation = p_answer, client_confirmed_at = now()
  where id = a.id;
  if p_answer = 'a_decaler' then
    perform app.notify(ar.user_id, 'rdv_a_decaler', jsonb_build_object(
      'chantier_id', c.id,
      'titre', c.title,
      'client', cp.first_name,
      'rendez_vous', a.starts_at
    ))
    from public.artisans ar
    left join public.profiles cp on cp.user_id = c.particulier_id
    where ar.id = c.artisan_id;
  end if;
  return p_answer;
end;
$$;
revoke execute on function public.answer_visit_confirmation(text, text) from public;
grant execute on function public.answer_visit_confirmation(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Annuler la visite depuis l'agenda
-- ---------------------------------------------------------------------------------------------
/**
 * Le patron ou un chef d'équipe annule une visite à venir, avec un motif : empêchement, météo, le
 * client a annulé, autre. Le client est prévenu (e-mail et notification « rdv_annule ») ; le
 * journal du chantier garde le motif. Le chantier ne change pas d'état : sans visite prévue, il
 * est de nouveau « Rendez-vous à fixer ». Contrat partagé avec l'appli (ADR 0516).
 */
create function public.artisan_cancel_visit(p_appointment uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.appointments;
  c public.chantiers;
begin
  select * into a from public.appointments where id = p_appointment for update;
  select * into c from public.chantiers
  where id = a.chantier_id
    and artisan_id = app.my_manager_artisan_id() and app.can_see_chantier(id, artisan_id)
  for update;
  if a.id is null or c.id is null then
    raise exception 'Rendez-vous introuvable' using errcode = '42501';
  end if;
  if p_reason is null or p_reason not in ('empechement', 'meteo', 'client', 'autre') then
    raise exception 'Choisissez un motif' using errcode = '22023';
  end if;
  if a.status <> 'planifie' or a.starts_at <= now() then
    raise exception 'Cette visite n''est plus à venir' using errcode = '22023';
  end if;
  update public.appointments set status = 'annule' where id = a.id;
  perform public.transition_chantier(c.id, 'visite_annulee', jsonb_build_object(
    'appointment_id', a.id,
    'rendez_vous', a.starts_at,
    'motif', p_reason
  ));
  perform app.notify(c.particulier_id, 'rdv_annule', jsonb_build_object(
    'chantier_id', c.id,
    'titre', c.title,
    'artisan', app.artisan_display_name(c.artisan_id),
    'rendez_vous', a.starts_at,
    'motif', p_reason
  ));
end;
$$;
revoke execute on function public.artisan_cancel_visit(uuid, text) from public, anon;
grant execute on function public.artisan_cancel_visit(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Le chef d'équipe est prévenu aussi quand un client demande à décaler
-- ---------------------------------------------------------------------------------------------
do $$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.share_notification_with_team()'::regprocedure);
  v_old constant text := '''creneau_choisi'', ''rdv_fixe'',';
begin
  if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, v_old, '')))
      / pg_catalog.length(v_old) = 1 then
    execute pg_catalog.replace(v_def, v_old, '''creneau_choisi'', ''rdv_a_decaler'', ''rdv_fixe'',');
  else
    raise notice 'share_notification_with_team : liste du chef introuvable, inchangée';
  end if;
end;
$$;
