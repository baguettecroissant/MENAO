-- Suivi du chantier (F-268, lot 8a du test de A à Z, ADR 0464).
-- 1. La visite planifiée est close (« effectue ») dès que le chantier quitte l'étape du rendez-vous
--    (devis envoyé, signé…) : elle n'est plus annoncée comme « prochain rendez-vous » au client ni
--    à l'artisan (points 79, P2-27, P2-44). Fait par transition_chantier(), seul point de passage.
-- 2. Le paiement du démarrage est inscrit au journal du chantier (chantier_events), comme
--    l'acompte (point 82) : événement « demarrage_paye », sans changement d'état.
-- 3. Liste des chantiers de l'artisan : photo de couverture = première photo du suivi (et non la
--    dernière, point 100), photo de la demande pour un chantier sans suivi (P2-6 bis), fin du
--    dernier jour de travaux (P2-37 : « Fin des travaux à déclarer » pas avant).
-- 4. Nouvelle date de démarrage : le premier jour de travaux prend la nouvelle heure (P2-32 bis).
-- 5. Photos des réserves (client, à la réception) et de leur levée (artisan) : table
--    reception_photos, fichiers privés dans « chantier-photos/<chantier>/reception/ » (points 94,
--    103, P2-45).

-- ---------------------------------------------------------------------------
-- 1. transition_chantier() : la visite se clôt quand le chantier avance
-- ---------------------------------------------------------------------------
create or replace function public.transition_chantier(
  p_chantier_id uuid,
  p_event public.chantier_event,
  p_details jsonb default '{}'::jsonb
)
returns public.chantier_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.chantier_status;
  v_to public.chantier_status;
begin
  select status into v_from from public.chantiers where id = p_chantier_id for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '22023';
  end if;
  if p_event = 'litige_resolu' then
    if v_from = 'en_litige' then
      select e.from_status into v_to from public.chantier_events e
      where e.chantier_id = p_chantier_id and e.event = 'litige_ouvert'
      order by e.created_at desc
      limit 1;
    end if;
  else
    select t.to_status into v_to from public.chantier_transitions t
    where t.from_status = v_from and t.event = p_event;
  end if;
  if v_to is null then
    raise exception 'Transition interdite : % depuis l''état %', p_event, v_from using errcode = '22023';
  end if;

  perform set_config('menao.transition_chantier', 'on', true);
  update public.chantiers set status = v_to where id = p_chantier_id;
  perform set_config('menao.transition_chantier', '', true);
  -- Le chantier quitte l'étape du rendez-vous vers le devis : la visite est faite (F-268).
  if v_from = 'rdv_planifie' and v_to not in ('annule', 'en_litige') then
    update public.appointments set status = 'effectue'
    where chantier_id = p_chantier_id and status = 'planifie';
  end if;
  insert into public.chantier_events (chantier_id, event, from_status, to_status, actor_id, actor_role, details)
  values (p_chantier_id, p_event, v_from, v_to, auth.uid(), coalesce(app.jwt_role()::text, 'systeme'),
    coalesce(p_details, '{}'::jsonb));
  return v_to;
end;
$$;
revoke execute on function public.transition_chantier(uuid, public.chantier_event, jsonb) from public, anon, authenticated;
grant execute on function public.transition_chantier(uuid, public.chantier_event, jsonb) to service_role;

-- Visites restées « planifiées » sur un chantier qui a déjà passé l'étape du devis.
update public.appointments a set status = 'effectue'
from public.chantiers c
where c.id = a.chantier_id
  and a.status = 'planifie'
  and c.status in ('devis_envoye', 'devis_en_revision', 'devis_signe', 'devis_refuse', 'acompte_paye',
    'planifie', 'en_cours', 'travaux_termines', 'reserves_a_lever', 'receptionne', 'cloture');

-- ---------------------------------------------------------------------------
-- 2. Paiement du démarrage au journal du chantier (sans changement d'état)
-- ---------------------------------------------------------------------------
insert into public.chantier_transitions (from_status, event, to_status)
select s::public.chantier_status, 'demarrage_paye', s::public.chantier_status
from unnest(array['en_cours', 'travaux_termines', 'reserves_a_lever', 'receptionne', 'en_litige']) s;

create or replace function public.record_payment(
  p_quote_id uuid,
  p_kind public.payment_kind,
  p_stripe_account_id text,
  p_session_id text,
  p_payment_intent_id text,
  p_amount_cents bigint,
  p_status public.payment_status
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
  c public.chantiers;
begin
  select * into p from public.payments
  where quote_id = p_quote_id and kind = p_kind and status in ('en_attente', 'en_cours', 'paye')
  for update;
  if not found then
    return 'inconnu';
  end if;
  if p.stripe_account_id <> p_stripe_account_id or p.amount_cents <> p_amount_cents then
    return 'incoherent';
  end if;
  if p.status = 'paye' then
    return 'deja_paye';
  end if;

  if p_status = 'paye' then
    update public.payments set status = 'paye', paid_at = now(),
      stripe_checkout_session_id = coalesce(p_session_id, stripe_checkout_session_id),
      stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id)
    where id = p.id;
    perform app.create_payment_invoice(p.id);
    -- L'argent est reçu dans tous les cas ; le chantier avance s'il attend ce paiement.
    select * into c from public.chantiers where id = p.chantier_id;
    if p.kind = 'acompte' and c.status = 'devis_signe' then
      perform public.transition_chantier(p.chantier_id, 'acompte_paye', jsonb_build_object(
        'payment_id', p.id, 'montant', p.amount_cents));
    elsif p.kind = 'solde' and c.status = 'receptionne' then
      perform public.transition_chantier(p.chantier_id, 'solde_paye', jsonb_build_object(
        'payment_id', p.id, 'montant', p.amount_cents));
    elsif p.kind = 'demarrage' then
      -- Inscrit au journal du chantier comme l'acompte (F-268), sans changer son état.
      if exists (select 1 from public.chantier_transitions t
                 where t.from_status = c.status and t.event = 'demarrage_paye') then
        perform public.transition_chantier(p.chantier_id, 'demarrage_paye', jsonb_build_object(
          'payment_id', p.id, 'montant', p.amount_cents));
      end if;
      perform app.notify(a.user_id, 'demarrage_paye'::public.notification_type, jsonb_build_object(
        'destinataire', 'artisan',
        'chantier_id', c.id,
        'titre', c.title,
        'client', cp.first_name,
        'montant', p.amount_cents
      ))
      from public.artisans a
      left join public.profiles cp on cp.user_id = c.particulier_id
      where a.id = c.artisan_id;
      perform app.notify(c.particulier_id, 'demarrage_paye'::public.notification_type, jsonb_build_object(
        'destinataire', 'client',
        'chantier_id', c.id,
        'titre', c.title,
        'artisan', app.artisan_display_name(c.artisan_id),
        'montant', p.amount_cents
      ));
    end if;
    return 'paye';
  elsif p_status = 'en_cours' then
    update public.payments set status = 'en_cours',
      stripe_checkout_session_id = coalesce(p_session_id, stripe_checkout_session_id),
      stripe_payment_intent_id = coalesce(p_payment_intent_id, stripe_payment_intent_id)
    where id = p.id;
    return 'en_cours';
  elsif p_status in ('echoue', 'annule') then
    -- Une ancienne session (remplacée ou expirée) ne remet pas en cause le paiement courant.
    if p.stripe_checkout_session_id is distinct from p_session_id then
      return 'ignore';
    end if;
    update public.payments set status = p_status where id = p.id;
    return p_status::text;
  end if;
  return 'ignore';
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Chantiers de l'artisan : couverture, photo de la demande, fin des travaux prévue
-- ---------------------------------------------------------------------------
drop function public.artisan_chantiers();

create function public.artisan_chantiers()
returns table (
  chantier_id uuid,
  request_id uuid,
  status public.chantier_status,
  title text,
  particulier_id uuid,
  client_first_name text,
  client_last_name text,
  adresse text,
  ville_nom text,
  code_postal text,
  appointment_at timestamptz,
  created_at timestamptz,
  start_at timestamptz,
  trade_code text,
  photo_path text,
  request_photo_path text,
  works_end_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.request_id, c.status, c.title, c.particulier_id, cp.first_name, cp.last_name,
    case when c.status <> 'annule' then c.adresse end, c.ville_nom, c.code_postal,
    -- Visite à venir, ou visite faite (gardée dans l'agenda) ; une visite close avant sa date
    -- n'a pas eu lieu et disparaît.
    (select a.starts_at from public.appointments a
      where a.chantier_id = c.id
        and (a.status = 'planifie' or (a.status = 'effectue' and a.starts_at <= now()))
      order by a.created_at desc limit 1),
    c.created_at, c.start_at, p.trade_code,
    -- Couverture : la première photo du suivi (vue d'ensemble), pas le dernier gros plan.
    (select u.storage_path from public.chantier_updates u
      where u.chantier_id = c.id and u.storage_path is not null
      order by u.created_at limit 1),
    (select pp.storage_path from public.project_photos pp
      where pp.project_id = r.project_id
      order by pp.sort_order, pp.created_at limit 1),
    (select max(w.ends_at) from public.chantier_work_slots w where w.chantier_id = c.id)
  from public.chantiers c
  left join public.profiles cp on cp.user_id = c.particulier_id
  left join public.requests r on r.id = c.request_id
  left join public.projects p on p.id = r.project_id
  where (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id))
  order by c.created_at desc
$$;

revoke execute on function public.artisan_chantiers() from public, anon;
grant execute on function public.artisan_chantiers() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Nouvelle date de démarrage : le premier jour prend la nouvelle heure
-- ---------------------------------------------------------------------------
create or replace function public.artisan_confirm_start(p_chantier_id uuid, p_date date, p_time time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.chantiers;
  v_start timestamptz;
  v_days integer;
  v_shift integer;
  v_first uuid;
begin
  select * into v from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v.status in ('rdv_planifie', 'devis_envoye', 'devis_en_revision', 'devis_signe') then
    raise exception 'La date de démarrage se confirme après le paiement de l''acompte' using errcode = '22023';
  end if;
  if v.status not in ('acompte_paye', 'planifie') then
    raise exception 'La date de démarrage ne peut plus être modifiée' using errcode = '22023';
  end if;
  v_start := app.chantier_start(p_date, p_time);
  update public.chantiers set start_at = v_start where id = p_chantier_id;

  if not exists (select 1 from public.chantier_work_slots w where w.chantier_id = p_chantier_id) then
    -- Jours de travaux prévus au devis signé (durée en jours), posés une fois.
    select (q.document #>> '{terms,duration_days}')::integer into v_days
    from public.quotes q
    where q.chantier_id = p_chantier_id and q.status = 'signe'
    order by q.version desc
    limit 1;
    insert into public.chantier_work_slots (chantier_id, artisan_id, starts_at, ends_at, created_by)
    select p_chantier_id, v.artisan_id,
      (d + p_time) at time zone 'Europe/Paris',
      (d + app.work_day_end(p_time)) at time zone 'Europe/Paris',
      auth.uid()
    from app.chantier_work_dates(p_date, coalesce(v_days, 1)) d;
  elsif v.start_at is not null and v.start_at is distinct from v_start
    and not exists (select 1 from public.chantier_work_slots w
                    where w.chantier_id = p_chantier_id and w.starts_at <= now()) then
    -- Nouvelle date : les jours de travaux suivent, à la même heure locale.
    v_shift := p_date - (v.start_at at time zone 'Europe/Paris')::date;
    update public.chantier_work_slots w
    set starts_at = ((w.starts_at at time zone 'Europe/Paris') + make_interval(days => v_shift))
                    at time zone 'Europe/Paris',
        ends_at = ((w.ends_at at time zone 'Europe/Paris') + make_interval(days => v_shift))
                  at time zone 'Europe/Paris'
    where w.chantier_id = p_chantier_id;
    -- Le premier jour commence à l'heure du démarrage (F-268, P2-32 bis) : 14 h 30 et non 8 h.
    select w.id into v_first from public.chantier_work_slots w
    where w.chantier_id = p_chantier_id
    order by w.starts_at
    limit 1;
    update public.chantier_work_slots w
    set starts_at = v_start,
        ends_at = greatest(w.ends_at, (p_date + app.work_day_end(p_time)) at time zone 'Europe/Paris')
    where w.id = v_first and (w.starts_at at time zone 'Europe/Paris')::date = p_date;
  end if;

  if v.status = 'acompte_paye' then
    perform public.transition_chantier(p_chantier_id, 'date_confirmee',
      jsonb_build_object('demarrage', v_start));
  elsif v.start_at is distinct from v_start then
    perform app.notify(v.particulier_id, 'demarrage_modifie', jsonb_build_object(
      'chantier_id', v.id,
      'titre', v.title,
      'artisan', app.artisan_display_name(v.artisan_id),
      'demarrage', v_start
    ));
  end if;
end;
$$;
revoke execute on function public.artisan_confirm_start(uuid, date, time) from public, anon;
grant execute on function public.artisan_confirm_start(uuid, date, time) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Photos des réserves et de leur levée
-- ---------------------------------------------------------------------------
-- « reserve » : photo du client sur ce qui reste à reprendre (réception, puis réserves à lever) ;
-- « levee » : photo de l'artisan, travaux repris (réserves à lever). Fichiers rangés par
-- process-upload dans « chantier-photos/<chantier>/reception/<fichier> » (bucket privé, lu par
-- les parties du chantier et l'équipe, URL signées).
create table public.reception_photos (
  id uuid primary key default gen_random_uuid(),
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  phase text not null check (phase in ('reserve', 'levee')),
  author_id uuid references auth.users (id) on delete set null,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  created_at timestamptz not null default clock_timestamp(),
  check (starts_with(storage_path, chantier_id::text || '/reception/'))
);
create index reception_photos_chantier_idx on public.reception_photos (chantier_id, created_at);
create index reception_photos_author_idx on public.reception_photos (author_id);
alter table public.reception_photos enable row level security;
-- Écriture par record_reception_photo (process-upload) seulement.
revoke all on public.reception_photos from anon, authenticated;
grant select on public.reception_photos to authenticated;

create policy "reception_photos : lecture par les parties ou l'équipe"
  on public.reception_photos for select to authenticated
  using (
    (select app.is_staff())
    or exists (
      select 1 from public.chantiers c
      where c.id = chantier_id
        and (c.particulier_id = (select auth.uid())
             or (c.artisan_id = (select app.my_artisan_id())
                 and app.can_see_chantier(c.id, c.artisan_id)))
    )
  );

-- Enregistre une photo déjà rangée par process-upload (service_role) : le client du chantier
-- pour les réserves (travaux terminés ou réserves à lever), l'entreprise pour la levée (réserves
-- à lever). 20 photos au plus par moment. La fonction appelante retire le fichier en cas de refus.
create function public.record_reception_photo(p_chantier_id uuid, p_user_id uuid, p_phase text,
  p_storage_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
begin
  if p_phase is null or p_phase not in ('reserve', 'levee') then
    return 'forbidden';
  end if;
  select * into c from public.chantiers where id = p_chantier_id for update;
  if not found then
    return 'forbidden';
  end if;
  if p_phase = 'reserve' and c.particulier_id is distinct from p_user_id then
    return 'forbidden';
  end if;
  if p_phase = 'levee' and c.artisan_id is distinct from app.artisan_id_of(p_user_id) then
    return 'forbidden';
  end if;
  if (p_phase = 'reserve' and c.status not in ('travaux_termines', 'reserves_a_lever'))
     or (p_phase = 'levee' and c.status <> 'reserves_a_lever') then
    return 'locked';
  end if;
  if (select count(*) from public.reception_photos
      where chantier_id = p_chantier_id and phase = p_phase) >= 20 then
    return 'limit';
  end if;
  insert into public.reception_photos (chantier_id, phase, author_id, storage_path)
  values (p_chantier_id, p_phase, p_user_id, p_storage_path);
  return 'ok';
end;
$$;
revoke execute on function public.record_reception_photo(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_reception_photo(uuid, uuid, text, text) to service_role;
