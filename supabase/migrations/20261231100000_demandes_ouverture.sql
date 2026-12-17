-- Demandes de travaux prêtes pour l'ouverture (lot 117, F-309, ADR 0501). Décisions des associés
-- du 17/12/2026 :
-- 1. une seule date d'ouverture, réglable par l'équipe et vérifiée par la base : avant, aucune
--    demande ne part, même en contournant l'écran ;
-- 2. un seul e-mail « C'est ouvert » le jour J, à ceux qui l'ont demandé, avec leur projet gardé ;
-- 3. à 5. une mauvaise demande signalée par l'artisan et confirmée par l'équipe (ou sans réponse de
--    l'équipe sous 48 h) ne compte ni dans le plafond du mois, ni dans l'objectif, ni dans la
--    priorité ; « injoignable » exige 3 essais depuis MENAO sur 48 h ; jamais de remboursement ;
-- 6. un artisan qui annule après avoir accepté : ticket pour l'équipe et nouvelle sélection
--    proposée au particulier, qui choisit ;
-- 7. téléphone du particulier vérifié par un code SMS avant son premier envoi (interrupteur de
--    l'équipe, allumé) ;
-- 9. le mois offert de démarrage n'est plus accordé (appel retiré de stripe-webhook).

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
alter type public.ticket_type add value if not exists 'demande_signalee';
alter type public.notification_type add value if not exists 'signalement_decide';
alter type public.notification_type add value if not exists 'artisan_injoignable';
alter type public.notification_type add value if not exists 'nouvelle_selection';

create type public.request_report_reason as enum ('injoignable', 'faux_particulier', 'doublon', 'pas_serieuse');
create type public.request_report_status as enum ('en_verification', 'confirme', 'refuse');

-- Remplacement d'un texte dans une fonction existante, présent une seule fois (sinon : erreur).
create function pg_temp.remplacer(p_fn regprocedure, p_old text, p_new text)
returns void
language plpgsql
as $$
declare
  v_def text := pg_catalog.pg_get_functiondef(p_fn);
begin
  if (pg_catalog.length(v_def) - pg_catalog.length(pg_catalog.replace(v_def, p_old, '')))
      / pg_catalog.length(p_old) <> 1 then
    raise exception 'Fonction % : texte attendu introuvable (%)', p_fn, p_old;
  end if;
  execute pg_catalog.replace(v_def, p_old, p_new);
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Date d'ouverture et interrupteur du code SMS (réglages de la plateforme)
-- ---------------------------------------------------------------------------
insert into public.platform_settings (key, value) values
  ('ouverture_demandes', to_jsonb('2027-04-01T00:00:00+02:00'::text)),
  ('verification_sms_particulier', 'true')
on conflict (key) do nothing;

create function app.requests_opens_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select (select s.value #>> '{}' from public.platform_settings s where s.key = 'ouverture_demandes')::timestamptz
$$;
revoke execute on function app.requests_opens_at() from public, anon, authenticated;

-- Sans date enregistrée : ouvert.
create function app.requests_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(now() >= app.requests_opens_at(), true)
$$;
revoke execute on function app.requests_open() from public, anon, authenticated;

-- « 1er avril 2027 » : la date d'ouverture en toutes lettres, jour de Paris.
create function app.requests_opening_label()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when extract(day from d) = 1 then '1er' else extract(day from d)::int::text end
    || ' ' || (array['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
      'septembre', 'octobre', 'novembre', 'décembre'])[extract(month from d)::int]
    || ' ' || extract(year from d)::int::text
  from (select (app.requests_opens_at() at time zone 'Europe/Paris')::date as d) x
$$;
revoke execute on function app.requests_opening_label() from public, anon, authenticated;

-- Lue par le site, l'application et Manon : une seule source.
create function public.requests_opening()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'opens_at', app.requests_opens_at(),
    'open', app.requests_open(),
    'sms', app.setting_enabled('verification_sms_particulier')
  )
$$;
revoke execute on function public.requests_opening() from public;
grant execute on function public.requests_opening() to anon, authenticated, service_role;

-- Réglage par l'équipe (administrateurs), journalisé.
create function public.admin_save_request_settings(p_opens_at timestamptz, p_sms boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  if p_opens_at is null or p_sms is null then
    raise exception 'Date d''ouverture et code SMS requis.' using errcode = '22023';
  end if;
  update public.platform_settings
  set value = to_jsonb(p_opens_at::text), updated_at = now(), updated_by = (select auth.uid())
  where key = 'ouverture_demandes';
  update public.platform_settings
  set value = to_jsonb(p_sms), updated_at = now(), updated_by = (select auth.uid())
  where key = 'verification_sms_particulier';
  perform app.audit('demandes.ouverture', 'platform_settings', null,
    jsonb_build_object('ouverture', p_opens_at, 'sms', p_sms));
end;
$$;
revoke execute on function public.admin_save_request_settings(timestamptz, boolean) from public, anon;
grant execute on function public.admin_save_request_settings(timestamptz, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Téléphone du particulier vérifié par un code SMS
-- ---------------------------------------------------------------------------
-- Numéros vérifiés de chaque compte (un nouveau numéro demande un nouveau code).
create table public.verified_phones (
  user_id uuid not null references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  verified_at timestamptz not null default now(),
  primary key (user_id, phone)
);
alter table public.verified_phones enable row level security;
revoke all on public.verified_phones from anon, authenticated;
grant select on public.verified_phones to authenticated;
create policy "verified_phones : lecture de ses numéros"
  on public.verified_phones for select to authenticated
  using (user_id = (select auth.uid()));

-- Codes envoyés : empreinte seulement, jamais le code ; accès par les fonctions ci-dessous.
create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+33[67][0-9]{8}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0 check (attempts >= 0),
  expires_at timestamptz not null default now() + interval '10 minutes',
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index phone_verifications_user_idx on public.phone_verifications (user_id, created_at desc);
create index phone_verifications_phone_idx on public.phone_verifications (phone, created_at desc);
alter table public.phone_verifications enable row level security;
revoke all on public.phone_verifications from anon, authenticated;

-- Appelée par la fonction phone-verify (clé serveur) : crée le code et le renvoie pour le SMS.
-- Null : numéro déjà vérifié pour ce compte. Portables français seulement (pas de SMS surtaxés
-- vers l'étranger) ; un code par minute ; 3 codes par numéro et 5 par compte sur 24 h.
create function public.phone_verification_start(p_user uuid, p_phone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  delete from public.phone_verifications where created_at < now() - interval '2 days';
  if p_phone is null or p_phone !~ '^\+33[67][0-9]{8}$' then
    raise exception 'Indiquez un numéro de portable français (06 ou 07).'
      using errcode = '22023', hint = 'numero_invalide';
  end if;
  if not exists (
    select 1 from auth.users u where u.id = p_user and not u.is_anonymous and u.email_confirmed_at is not null
  ) then
    raise exception 'Compte particulier confirmé requis' using errcode = '42501';
  end if;
  if exists (select 1 from public.verified_phones v where v.user_id = p_user and v.phone = p_phone) then
    return null;
  end if;
  if exists (
    select 1 from public.phone_verifications v
    where v.user_id = p_user and v.created_at > now() - interval '60 seconds'
  ) then
    raise exception 'Un code vient de partir : attendez une minute avant d''en demander un autre.'
      using errcode = '22023', hint = 'attendre';
  end if;
  if (select count(*) from public.phone_verifications v
      where v.phone = p_phone and v.created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.phone_verifications v
      where v.user_id = p_user and v.created_at > now() - interval '1 day') >= 5 then
    raise exception 'Trop de codes demandés aujourd''hui : réessayez demain.'
      using errcode = '22023', hint = 'trop_de_codes';
  end if;
  v_code := pg_catalog.lpad(
    ((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into public.phone_verifications (user_id, phone, code_hash)
  values (p_user, p_phone, encode(extensions.digest(p_user::text || ':' || p_phone || ':' || v_code, 'sha256'), 'hex'));
  return v_code;
end;
$$;
revoke execute on function public.phone_verification_start(uuid, text) from public, anon, authenticated;
grant execute on function public.phone_verification_start(uuid, text) to service_role;

-- Code saisi par le particulier : « ok », « faux » (essai compté) ou « expire » (5 essais au plus).
create function public.verify_phone_code(p_phone text, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.phone_verifications;
begin
  if auth.uid() is null then
    raise exception 'Compte requis' using errcode = '42501';
  end if;
  select * into v from public.phone_verifications
  where user_id = auth.uid() and phone = p_phone and verified_at is null and expires_at > now()
  order by created_at desc
  limit 1
  for update;
  if not found or v.attempts >= 5 then
    return 'expire';
  end if;
  if v.code_hash <> encode(extensions.digest(
       auth.uid()::text || ':' || p_phone || ':' || coalesce(btrim(p_code), ''), 'sha256'), 'hex') then
    update public.phone_verifications set attempts = attempts + 1 where id = v.id;
    return 'faux';
  end if;
  update public.phone_verifications set verified_at = now() where id = v.id;
  insert into public.verified_phones (user_id, phone) values (auth.uid(), p_phone)
  on conflict (user_id, phone) do nothing;
  return 'ok';
end;
$$;
revoke execute on function public.verify_phone_code(text, text) from public, anon;
grant execute on function public.verify_phone_code(text, text) to authenticated;

-- Demande au téléphone (Manon) : numéro dicté identique au numéro de l'appel = vérifié.
alter table public.voice_work_requests add column phone_verified boolean not null default false;
-- Lien de l'e-mail d'ouverture (projet gardé du site, sans coordonnées dictées).
alter table public.project_transfers add column via_ouverture boolean not null default false;

-- Numéro vérifié pour ce compte, ou numéro de l'appel d'une demande préparée par Manon.
create function app.phone_verified_for(p_user uuid, p_phone text, p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_phone is not null and (
    exists (select 1 from public.verified_phones v where v.user_id = p_user and v.phone = p_phone)
    or exists (
      select 1 from public.voice_work_requests w
      join public.projects p on p.id = p_project
      where w.project_id in (p.id, p.parent_project_id) and w.phone = p_phone and w.phone_verified
    )
  )
$$;
revoke execute on function app.phone_verified_for(uuid, text, uuid) from public, anon, authenticated;

-- L'artisan voit si le numéro est vérifié.
alter table public.requests add column phone_verified boolean not null default false;

-- Verrou de la base : toute demande envoyée par un utilisateur connecté passe ici (site,
-- application, widget, demande préparée…). Scripts, tâches planifiées et tests en superutilisateur
-- (sans utilisateur connecté) ne sont pas concernés.
create function app.guard_new_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.phone_verified := app.phone_verified_for(new.particulier_id, new.contact_phone, new.project_id);
  if auth.uid() is null then
    return new;
  end if;
  if not app.requests_open() then
    raise exception 'Les demandes de travaux ouvrent le %.', app.requests_opening_label()
      using errcode = '22023', hint = 'demandes_fermees';
  end if;
  if not new.phone_verified and app.setting_enabled('verification_sms_particulier') then
    raise exception 'Confirmez d''abord votre numéro avec le code reçu par SMS.'
      using errcode = '22023', hint = 'telephone_a_verifier';
  end if;
  return new;
end;
$$;
create trigger requests_guard
  before insert on public.requests
  for each row execute function app.guard_new_request();

-- ---------------------------------------------------------------------------
-- 3. Alerte « Me prévenir » : projet gardé, un seul e-mail le jour J, puis effacée
-- ---------------------------------------------------------------------------
alter table public.launch_alerts
  add column project_id uuid references public.projects (id) on delete set null,
  add column first_name text check (char_length(first_name) <= 60),
  add column phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column phone_verified boolean not null default false,
  add column sending_at timestamptz;
create index launch_alerts_project_idx on public.launch_alerts (project_id) where project_id is not null;

drop function public.subscribe_launch_alert(text, boolean, text, public.push_platform);
create function public.subscribe_launch_alert(
  p_email text default null,
  p_email_consent boolean default false,
  p_push_token text default null,
  p_platform public.push_platform default null,
  p_project_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_token text := nullif(trim(coalesce(p_push_token, '')), '');
  -- Projet gardé : seulement celui de la personne connectée (session anonyme comprise).
  v_project uuid := (
    select p.id from public.projects p where p.id = p_project_id and p.user_id = (select auth.uid())
  );
begin
  if v_email is null and v_token is null then
    raise exception 'Une adresse e-mail ou une notification est nécessaire' using errcode = '22023';
  end if;
  if v_email is not null and not coalesce(p_email_consent, false) then
    raise exception 'Accord requis pour l''e-mail d''ouverture' using errcode = '22023';
  end if;
  if v_token is not null and p_platform is null then
    raise exception 'Plateforme requise avec une notification' using errcode = '22023';
  end if;
  if v_email is not null then
    insert into public.launch_alerts (email, email_consent_at, project_id)
    values (v_email, now(), v_project)
    on conflict (email) do update
      set project_id = coalesce(excluded.project_id, public.launch_alerts.project_id);
  end if;
  if v_token is not null then
    insert into public.launch_alerts (push_token, platform)
    values (v_token, p_platform)
    on conflict (push_token) do update set platform = excluded.platform;
  end if;
end;
$$;
revoke execute on function public.subscribe_launch_alert(text, boolean, text, public.push_platform, uuid) from public;
grant execute on function public.subscribe_launch_alert(text, boolean, text, public.push_platform, uuid)
  to anon, authenticated;

-- Manon, avant l'ouverture (clé serveur) : le projet est noté et l'e-mail du jour J promis ; rien
-- ne part avant. Accord donné au téléphone après le récapitulatif.
-- TODO(legal) : valider le recueil oral de l'accord pour l'e-mail d'ouverture.
create function public.voice_keep_for_opening(
  p_project_id uuid,
  p_first_name text,
  p_email text,
  p_phone text,
  p_phone_verified boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.projects p join auth.users u on u.id = p.user_id
    where p.id = p_project_id and u.is_anonymous and p.status in ('brouillon', 'criteres_valides')
  ) then
    raise exception 'Projet introuvable' using errcode = '42501';
  end if;
  if (select count(*) from public.launch_alerts a
      where a.phone = p_phone and a.created_at > now() - interval '1 day') >= 3 then
    raise exception 'Trop de projets notés pour ce numéro aujourd''hui' using errcode = '22023';
  end if;
  insert into public.launch_alerts (email, email_consent_at, project_id, first_name, phone, phone_verified)
  values (lower(btrim(p_email)), now(), p_project_id, nullif(btrim(left(p_first_name, 60)), ''), p_phone,
    coalesce(p_phone_verified, false))
  on conflict (email) do update set
    email_consent_at = now(),
    project_id = excluded.project_id,
    first_name = excluded.first_name,
    phone = excluded.phone,
    phone_verified = excluded.phone_verified;
end;
$$;
revoke execute on function public.voice_keep_for_opening(uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.voice_keep_for_opening(uuid, text, text, text, boolean) to service_role;

-- Jour J (fonction notify, clé serveur) : alertes à envoyer, avec le lien qui ramène au projet.
-- Projet d'une session anonyme : lien de reprise de 30 jours (page « demande préparée ») ; projet
-- d'un compte : la page des artisans ; sans projet : l'accueil.
create function public.claim_launch_alerts(p_limit integer default 50)
returns table (
  id uuid,
  email text,
  push_token text,
  platform public.push_platform,
  path text,
  first_name text,
  trade_label text,
  summary text,
  ville_nom text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.launch_alerts;
  p record;
  v_token text;
  v_transfer uuid;
begin
  if not app.requests_open() then
    return;
  end if;
  for a in
    select * from public.launch_alerts x
    where x.sending_at is null or x.sending_at < now() - interval '1 hour'
    order by x.created_at
    limit greatest(1, least(coalesce(p_limit, 50), 200))
    for update skip locked
  loop
    update public.launch_alerts set sending_at = now() where launch_alerts.id = a.id;
    id := a.id;
    email := a.email::text;
    push_token := a.push_token;
    platform := a.platform;
    first_name := a.first_name;
    path := '/';
    trade_label := null;
    summary := null;
    ville_nom := null;
    select pr.id, pr.user_id, pr.status, pr.summary, pr.ville_nom, t.label, u.is_anonymous
    into p
    from public.projects pr
    join auth.users u on u.id = pr.user_id
    left join public.trades t on t.code = pr.trade_code
    where pr.id = a.project_id;
    if p.id is not null then
      trade_label := p.label;
      summary := app.scrub_contacts(p.summary);
      ville_nom := p.ville_nom;
      if p.status in ('brouillon', 'criteres_valides') then
        if p.is_anonymous then
          v_token := encode(extensions.gen_random_bytes(32), 'hex');
          insert into public.project_transfers (project_id, from_user_id, token_hash, expires_at,
            via_telephone, via_ouverture)
          values (p.id, p.user_id, encode(extensions.digest(v_token, 'sha256'), 'hex'),
            now() + interval '30 days', a.phone is not null, true)
          returning project_transfers.id into v_transfer;
          if a.first_name is not null and a.phone is not null and a.email is not null then
            insert into public.voice_work_requests (project_id, transfer_id, first_name, email, phone, phone_verified)
            values (p.id, v_transfer, a.first_name, a.email::text, a.phone, a.phone_verified);
          end if;
          path := '/demande-preparee/' || v_token;
        else
          path := '/recherche/' || p.id || '/artisans';
        end if;
      end if;
    end if;
    return next;
  end loop;
end;
$$;
revoke execute on function public.claim_launch_alerts(integer) from public, anon, authenticated;
grant execute on function public.claim_launch_alerts(integer) to service_role;

-- Envoi réussi : l'alerte est effacée (adresse comprise).
create function public.launch_alerts_sent(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.launch_alerts where id = any (coalesce(p_ids, '{}'))
$$;
revoke execute on function public.launch_alerts_sent(uuid[]) from public, anon, authenticated;
grant execute on function public.launch_alerts_sent(uuid[]) to service_role;

-- Lien de reprise de l'e-mail d'ouverture : la page « demande préparée » le lit aussi sans
-- coordonnées dictées.
select pg_temp.remplacer('public.voice_work_request_preview(text)'::regprocedure,
  'join public.voice_work_requests v on v.transfer_id = t.id',
  'left join public.voice_work_requests v on v.transfer_id = t.id');
select pg_temp.remplacer('public.voice_work_request_preview(text)'::regprocedure,
  'and u.is_anonymous',
  'and u.is_anonymous
    and (v.id is not null or t.via_ouverture)');

-- La file d'envoi se réveille aussi pour les alertes du jour J.
select pg_temp.remplacer('app.dispatch_notifications()'::regprocedure,
  '  ) then
    return;
  end if;',
  '  ) and not (
    app.requests_open() and exists (
      select 1 from public.launch_alerts a
      where a.sending_at is null or a.sending_at < now() - interval ''1 hour''
    )
  ) then
    return;
  end if;');

-- ---------------------------------------------------------------------------
-- 4. Mauvaises demandes : signalement de l'artisan, décision de l'équipe, décompte
-- ---------------------------------------------------------------------------
-- Appels lancés depuis MENAO (bouton « Appeler » de la demande) : essais de contact tracés.
create table public.request_call_attempts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index request_call_attempts_request_idx on public.request_call_attempts (request_id, created_at);
alter table public.request_call_attempts enable row level security;
revoke all on public.request_call_attempts from anon, authenticated;
grant select on public.request_call_attempts to authenticated;
create policy "request_call_attempts : lecture par l'artisan et l'équipe MENAO"
  on public.request_call_attempts for select to authenticated
  using (
    (select app.is_staff()) or exists (
      select 1 from public.requests r
      where r.id = request_id and r.artisan_id = (select app.my_manager_artisan_id())
    )
  );

create function public.artisan_log_call(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.requests r
    where r.id = p_request_id and r.status = 'acceptee'
      and (r.artisan_id = app.my_manager_artisan_id() or exists (
        select 1 from public.chantiers ch
        where ch.request_id = r.id and app.can_see_chantier(ch.id, ch.artisan_id)))
  ) then
    raise exception 'Demande introuvable' using errcode = '42501';
  end if;
  -- Un appel compte une fois par tranche de 10 minutes.
  if exists (
    select 1 from public.request_call_attempts c
    where c.request_id = p_request_id and c.created_at > now() - interval '10 minutes'
  ) then
    return;
  end if;
  insert into public.request_call_attempts (request_id, user_id) values (p_request_id, auth.uid());
end;
$$;
revoke execute on function public.artisan_log_call(uuid) from public, anon;
grant execute on function public.artisan_log_call(uuid) to authenticated;

-- Essais de contact depuis MENAO : messages de l'artisan (ou de son équipe) dans la conversation
-- du chantier et appels lancés depuis la demande ; le client a-t-il répondu depuis le premier ?
create function app.request_contact_attempts(p_request_id uuid)
returns table (messages integer, calls integer, first_at timestamptz, last_at timestamptz, client_replied boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with r as (
    select q.id, q.particulier_id, ch.id as chantier_id
    from public.requests q
    left join public.chantiers ch on ch.request_id = q.id
    where q.id = p_request_id
  ),
  sent as (
    select m.created_at from public.messages m join r on m.chantier_id = r.chantier_id
    where m.author_id <> r.particulier_id and m.hidden_at is null
  ),
  called as (
    select c.created_at from public.request_call_attempts c where c.request_id = p_request_id
  ),
  att as (
    select created_at from sent union all select created_at from called
  )
  select
    (select count(*) from sent)::integer,
    (select count(*) from called)::integer,
    (select min(created_at) from att),
    (select max(created_at) from att),
    exists (
      select 1 from public.messages m join r on m.chantier_id = r.chantier_id
      where m.author_id = r.particulier_id and m.created_at > (select min(created_at) from att)
    )
$$;
revoke execute on function app.request_contact_attempts(uuid) from public, anon, authenticated;

create table public.request_reports (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.requests (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  reason public.request_report_reason not null,
  detail text check (char_length(detail) <= 1000),
  -- Essais de contact au moment du signalement (preuve pour l'équipe).
  messages_count integer not null default 0 check (messages_count >= 0),
  calls_count integer not null default 0 check (calls_count >= 0),
  first_attempt_at timestamptz,
  last_attempt_at timestamptz,
  status public.request_report_status not null default 'en_verification',
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  decision_note text check (char_length(decision_note) <= 500),
  -- Sans réponse de l'équipe sous 48 h : confirmé d'office.
  auto boolean not null default false,
  ticket_id uuid references public.tickets (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint request_reports_decision check ((status = 'en_verification') = (decided_at is null))
);
create index request_reports_artisan_idx on public.request_reports (artisan_id, created_at desc);
create index request_reports_pending_idx on public.request_reports (created_at) where status = 'en_verification';
create index request_reports_ticket_idx on public.request_reports (ticket_id);
alter table public.request_reports enable row level security;
revoke all on public.request_reports from anon, authenticated;
grant select on public.request_reports to authenticated;
create policy "request_reports : lecture par l'artisan et l'équipe MENAO"
  on public.request_reports for select to authenticated
  using ((select app.is_staff()) or artisan_id = (select app.my_manager_artisan_id()));

-- Demande qui ne compte pas : signalement confirmé.
create function app.request_uncounted(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.request_reports rr where rr.request_id = p_request_id and rr.status = 'confirme'
  )
$$;
revoke execute on function app.request_uncounted(uuid) from public, anon, authenticated;

-- Demandes du mois qui ne comptent pas (affichées à l'artisan).
create function app.artisan_month_uncounted(p_artisan_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.requests r
  join public.request_reports rr on rr.request_id = r.id and rr.status = 'confirme'
  where r.artisan_id = p_artisan_id
    and r.created_at >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
$$;
revoke execute on function app.artisan_month_uncounted(uuid) from public, anon, authenticated;

select pg_temp.remplacer('app.artisan_month_requests(uuid)'::regprocedure,
  'and coalesce(p.preferred_artisan_id = r.artisan_id, false) is false',
  'and coalesce(p.preferred_artisan_id = r.artisan_id, false) is false
    -- Mauvaise demande confirmée (lot 117, ADR 0501) : hors du plafond du mois.
    and not app.request_uncounted(r.id)');
select pg_temp.remplacer('app.artisan_requests_30d(uuid)'::regprocedure,
  'and not coalesce(p.preferred_artisan_id = r.artisan_id, false)',
  'and not coalesce(p.preferred_artisan_id = r.artisan_id, false)
    -- Mauvaise demande confirmée (lot 117, ADR 0501) : hors de l''objectif et de la priorité.
    and not app.request_uncounted(r.id)');
select pg_temp.remplacer('public.my_plan_usage()'::regprocedure,
  '''recues'', app.artisan_month_requests(a.id),',
  '''recues'', app.artisan_month_requests(a.id),
      ''ne_comptent_pas'', app.artisan_month_uncounted(a.id),');

-- Fiche de la demande : numéro vérifié, artisans contactés, signalement et essais de contact.
select pg_temp.remplacer('public.artisan_request_detail(uuid)'::regprocedure,
  '''chantier_id'', (select ch.id from public.chantiers ch where ch.request_id = r.id)',
  '''chantier_id'', (select ch.id from public.chantiers ch where ch.request_id = r.id),
    -- Lot 117 (ADR 0501).
    ''phone_verified'', r.phone_verified,
    ''artisans_contactes'', (select count(*) from public.requests x where x.project_id = r.project_id and x.status <> ''a_verifier''),
    ''signalement'', (select jsonb_build_object(''motif'', rr.reason, ''statut'', rr.status, ''cree_le'', rr.created_at,
      ''decide_le'', rr.decided_at, ''auto'', rr.auto) from public.request_reports rr where rr.request_id = r.id),
    ''essais'', case when r.status = ''acceptee'' then (select to_jsonb(e) from app.request_contact_attempts(r.id) e) end');

-- Règle « injoignable » : 3 essais depuis MENAO, le premier il y a 48 h au moins, sans réponse.
create function app.unreachable_proven(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(e.messages + e.calls >= 3 and e.first_at <= now() - interval '48 hours' and not e.client_replied, false)
  from app.request_contact_attempts(p_request_id) e
$$;
revoke execute on function app.unreachable_proven(uuid) from public, anon, authenticated;

-- Signalement (artisan ou son équipe de direction) : ticket pour l'équipe, réponse sous 48 h.
create function app.create_request_report(
  p_request_id uuid,
  p_reason public.request_report_reason,
  p_detail text,
  p_user uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  e record;
  v_email text;
  v_ticket uuid;
  v_id uuid;
begin
  select q.id, q.project_id, q.artisan_id, q.particulier_id, t.label as metier, p.ville_nom,
    coalesce(nullif(btrim(app.scrub_contacts(p.summary)), ''), t.label) as titre,
    (select ch.id from public.chantiers ch where ch.request_id = q.id) as chantier_id
  into r
  from public.requests q
  join public.projects p on p.id = q.project_id
  left join public.trades t on t.code = p.trade_code
  where q.id = p_request_id;
  select * into e from app.request_contact_attempts(p_request_id);
  select u.email into v_email from auth.users u where u.id = p_user;
  insert into public.tickets (type, user_id, project_id, chantier_id, contact_email, subject, message, due_at)
  values ('demande_signalee', p_user, r.project_id, r.chantier_id, lower(coalesce(v_email, 'support@menao.fr')),
    left(format('Demande signalée (%s) : %s%s',
      case p_reason when 'injoignable' then 'client injoignable' when 'faux_particulier' then 'faux particulier'
        when 'doublon' then 'doublon' else 'pas sérieuse' end,
      coalesce(r.metier, 'demande'), coalesce(' à ' || r.ville_nom, '')), 150),
    coalesce(nullif(btrim(left(p_detail, 1000)), ''), 'Signalée par l''artisan depuis la demande.'),
    now() + interval '2 days')
  returning id into v_ticket;
  insert into public.request_reports (request_id, artisan_id, project_id, reason, detail, messages_count,
    calls_count, first_attempt_at, last_attempt_at, ticket_id)
  values (r.id, r.artisan_id, r.project_id, p_reason, nullif(btrim(left(p_detail, 1000)), ''),
    coalesce(e.messages, 0), coalesce(e.calls, 0), e.first_at, e.last_at, v_ticket)
  returning id into v_id;
  -- Le particulier est prévenu qu'un artisan n'arrive pas à le joindre.
  if p_reason = 'injoignable' then
    perform app.notify(r.particulier_id, 'artisan_injoignable', jsonb_build_object(
      'artisan', app.artisan_display_name(r.artisan_id),
      'titre', r.titre,
      'chantier_id', r.chantier_id
    ));
  end if;
  return v_id;
end;
$$;
revoke execute on function app.create_request_report(uuid, public.request_report_reason, text, uuid)
  from public, anon, authenticated;

create function public.artisan_report_request(
  p_request_id uuid,
  p_reason public.request_report_reason,
  p_detail text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.requests q
    where q.id = p_request_id and q.artisan_id = app.my_manager_artisan_id() and q.status <> 'a_verifier'
  ) then
    raise exception 'Demande introuvable' using errcode = '42501';
  end if;
  if exists (select 1 from public.request_reports rr where rr.request_id = p_request_id) then
    raise exception 'Vous avez déjà signalé cette demande.' using errcode = '22023';
  end if;
  if p_reason is null then
    raise exception 'Choisissez un motif.' using errcode = '22023';
  end if;
  if p_reason = 'injoignable' and not app.unreachable_proven(p_request_id) then
    raise exception 'Pour « injoignable », il faut 3 essais depuis MENAO (messages ou appels) sur 48 heures, sans réponse du client.'
      using errcode = '22023';
  end if;
  return app.create_request_report(p_request_id, p_reason, p_detail, auth.uid());
end;
$$;
revoke execute on function public.artisan_report_request(uuid, public.request_report_reason, text) from public, anon;
grant execute on function public.artisan_report_request(uuid, public.request_report_reason, text) to authenticated;

-- Décision (équipe ou d'office) : ticket résolu, artisan prévenu.
create function app.close_request_report(p_id uuid, p_confirm boolean, p_note text, p_auto boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.request_reports;
begin
  update public.request_reports set
    status = case when p_confirm then 'confirme' else 'refuse' end::public.request_report_status,
    decided_at = now(),
    decided_by = case when p_auto then null else auth.uid() end,
    decision_note = nullif(btrim(left(p_note, 500)), ''),
    auto = p_auto
  where id = p_id and status = 'en_verification'
  returning * into v;
  if not found then
    raise exception 'Signalement déjà traité.' using errcode = '22023';
  end if;
  update public.tickets set status = 'resolu', resolved_at = now(),
    handled_by = case when p_auto then handled_by else auth.uid() end
  where id = v.ticket_id and status <> 'resolu';
  perform app.notify(a.user_id, 'signalement_decide', jsonb_build_object(
    'request_id', v.request_id,
    'titre', coalesce(nullif(btrim(app.scrub_contacts(p.summary)), ''), t.label),
    'confirme', p_confirm,
    'auto', p_auto,
    'note', nullif(btrim(left(p_note, 500)), '')
  ))
  from public.artisans a, public.projects p
  left join public.trades t on t.code = p.trade_code
  where a.id = v.artisan_id and p.id = v.project_id;
end;
$$;
revoke execute on function app.close_request_report(uuid, boolean, text, boolean) from public, anon, authenticated;

create function public.staff_decide_request_report(p_report_id uuid, p_confirm boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_staff();
  if p_confirm is null then
    raise exception 'Décision requise.' using errcode = '22023';
  end if;
  perform app.close_request_report(p_report_id, p_confirm, p_note, false);
  perform app.audit('demande.signalement', 'request_reports', p_report_id,
    jsonb_build_object('confirme', p_confirm));
end;
$$;
revoke execute on function public.staff_decide_request_report(uuid, boolean, text) from public, anon;
grant execute on function public.staff_decide_request_report(uuid, boolean, text) to authenticated;

-- Sans réponse de l'équipe sous 48 h : la demande ne compte pas d'office.
create function app.auto_confirm_request_reports()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select rr.id from public.request_reports rr
    where rr.status = 'en_verification' and rr.created_at <= now() - interval '48 hours'
    order by rr.created_at
  loop
    perform app.close_request_report(v_id, true, null, true);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function app.auto_confirm_request_reports() from public, anon, authenticated;
select cron.schedule('menao-signalements-demandes', '25 * * * *', 'select app.auto_confirm_request_reports()');

-- Signalements de l'artisan (page Demandes).
create function public.my_request_reports(p_limit integer default 20)
returns table (
  id uuid,
  request_id uuid,
  reason public.request_report_reason,
  status public.request_report_status,
  auto boolean,
  created_at timestamptz,
  decided_at timestamptz,
  client_first_name text,
  titre text
)
language sql
stable
security definer
set search_path = ''
as $$
  select rr.id, rr.request_id, rr.reason, rr.status, rr.auto, rr.created_at, rr.decided_at,
    cp.first_name, coalesce(nullif(btrim(app.scrub_contacts(p.summary)), ''), t.label)
  from public.request_reports rr
  join public.requests q on q.id = rr.request_id
  join public.projects p on p.id = rr.project_id
  left join public.trades t on t.code = p.trade_code
  left join public.profiles cp on cp.user_id = q.particulier_id
  where rr.artisan_id = app.my_manager_artisan_id()
  order by rr.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100))
$$;
revoke execute on function public.my_request_reports(integer) from public, anon;
grant execute on function public.my_request_reports(integer) to authenticated;

-- Fiche du ticket : le signalement et ce que MENAO a vu (équipe).
create function public.staff_request_report(p_ticket_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  perform app.require_staff();
  select jsonb_build_object(
    'id', rr.id,
    'request_id', rr.request_id,
    'motif', rr.reason,
    'statut', rr.status,
    'auto', rr.auto,
    'detail', rr.detail,
    'messages', rr.messages_count,
    'appels', rr.calls_count,
    'premier_essai', rr.first_attempt_at,
    'dernier_essai', rr.last_attempt_at,
    'client_a_repondu', (select e.client_replied from app.request_contact_attempts(rr.request_id) e),
    'artisan', app.artisan_display_name(rr.artisan_id),
    'formule', (select s.plan_code from public.subscriptions s where s.artisan_id = rr.artisan_id
      order by s.created_at desc limit 1),
    'recoupements', (
      select coalesce(jsonb_agg(distinct s.motif), '[]')
      from public.requests q, app.request_suspicion(q.particulier_id, q.project_id, q.contact_phone) s
      where q.id = rr.request_id
    ),
    'cree_le', rr.created_at,
    'decide_le', rr.decided_at,
    'note', rr.decision_note
  ) into v
  from public.request_reports rr
  where rr.ticket_id = p_ticket_id;
  return v;
end;
$$;
revoke execute on function public.staff_request_report(uuid) from public, anon;
grant execute on function public.staff_request_report(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Filet : un artisan annule après avoir accepté
-- ---------------------------------------------------------------------------
-- Ticket pour l'équipe quand plus aucun artisan ne suit la demande ; le particulier reçoit le lien
-- pour choisir d'autres artisans (notification « chantier annulé ») ; le motif de l'artisan
-- « injoignable » ou « pas sérieuse » devient un signalement quand la règle est remplie.
create or replace function public.artisan_cancel_chantier(
  p_chantier_id uuid,
  p_reason text,
  p_report public.artisan_report_kind default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.chantiers;
  v_alone boolean;
  r record;
begin
  select * into v from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v.status not in ('rdv_planifie', 'devis_envoye', 'devis_en_revision') then
    raise exception 'Ce chantier ne peut plus être annulé' using errcode = '22023';
  end if;
  -- Plus aucun autre artisan ne suit ce projet : nouvelle sélection (lot 117, ADR 0501).
  v_alone := v.request_id is not null and v.project_id is not null and not exists (
    select 1 from public.requests q
    where q.project_id = v.project_id and q.id <> v.request_id and q.status in ('envoyee', 'acceptee', 'a_verifier')
  );
  perform public.transition_chantier(p_chantier_id, 'annulation', jsonb_strip_nulls(jsonb_build_object(
    'par', 'artisan',
    'motif', nullif(btrim(left(p_reason, 500)), ''),
    'project_id', case when v_alone then v.project_id end,
    'nouvelle_selection', case when v_alone then true end
  )));
  update public.appointments set status = 'annule' where chantier_id = p_chantier_id and status = 'planifie';
  update public.requests set status = 'annulee' where id = v.request_id;

  if p_report is not null then
    insert into public.chantier_reports (chantier_id, project_id, artisan_id, kind)
    values (v.id, v.project_id, v.artisan_id, p_report)
    on conflict (chantier_id) do nothing;
    update public.partner_commissions set
      status = 'annulee',
      review_reason = null,
      cancel_reason = 'Signalée par l''artisan : ' || case p_report
        when 'client_injoignable' then 'client injoignable'
        when 'client_absent' then 'client absent au rendez-vous'
        else 'demande pas sérieuse'
      end
    where project_id = v.project_id and kind = 'demande_qualifiee' and status = 'en_attente';
    -- Mauvaise demande : signalement pour l'équipe (injoignable : avec les 3 essais tracés).
    if v.request_id is not null
       and not exists (select 1 from public.request_reports rr where rr.request_id = v.request_id)
       and (p_report = 'fausse_demande'
            or (p_report = 'client_injoignable' and app.unreachable_proven(v.request_id))) then
      perform app.create_request_report(v.request_id,
        case p_report when 'fausse_demande' then 'pas_serieuse' else 'injoignable' end::public.request_report_reason,
        nullif(btrim(left(p_reason, 500)), ''), auth.uid());
    end if;
  end if;

  if v_alone then
    select p.user_id, u.email, p.ville_nom, t.label as metier into r
    from public.projects p
    left join auth.users u on u.id = p.user_id
    left join public.trades t on t.code = p.trade_code
    where p.id = v.project_id;
    if r.email is not null then
      insert into public.tickets (type, user_id, project_id, chantier_id, contact_email, subject, message, due_at)
      values ('demande_sans_reponse', r.user_id, v.project_id, v.id, lower(r.email),
        left(format('Demande sans artisan : %s%s', coalesce(r.metier, 'projet'),
          coalesce(' à ' || r.ville_nom, '')), 150),
        left(format('%s a annulé après avoir accepté%s. Le client a reçu le lien pour choisir d''autres artisans ; proposer une sélection si besoin.',
          app.artisan_display_name(v.artisan_id),
          coalesce(' (motif : ' || nullif(btrim(left(p_reason, 300)), '') || ')', '')), 2000),
        now() + interval '1 day');
    end if;
  end if;
end;
$$;

-- Notification « chantier annulé » : projet et nouvelle sélection, pour le lien du particulier.
select pg_temp.remplacer('app.notify_chantier_event()'::regprocedure,
  '''artisan'', app.artisan_display_name(c.artisan_id),
        ''rendez_vous'', new.details ->> ''rendez_vous'',',
  '''artisan'', app.artisan_display_name(c.artisan_id),
        ''rendez_vous'', new.details ->> ''rendez_vous'',
        ''project_id'', new.details ->> ''project_id'',
        ''nouvelle_selection'', (new.details ->> ''nouvelle_selection'')::boolean,');

-- Nouvelle sélection calculée par le classement habituel, sans les artisans déjà contactés.
create function public.staff_project_selection(p_project_id uuid)
returns table (artisan_id uuid, display_name text, distance_km numeric, available_now boolean, hors_zone boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform app.require_staff();
  return query
  select m.artisan_id, m.display_name, m.distance_km, m.available_now, m.hors_zone
  from public.match_artisans(p_project_id, 20) m
  where not exists (
    select 1 from public.requests q where q.project_id = p_project_id and q.artisan_id = m.artisan_id
  )
  limit 3;
end;
$$;
revoke execute on function public.staff_project_selection(uuid) from public, anon;
grant execute on function public.staff_project_selection(uuid) to authenticated;

-- L'équipe envoie la sélection au particulier, qui choisit (rien ne part sans lui).
create function public.staff_send_selection(p_project_id uuid, p_artisan_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := (select coalesce(array_agg(distinct x), '{}') from unnest(p_artisan_ids) x);
  v_ok uuid[];
  p record;
begin
  perform app.require_staff();
  if cardinality(v_ids) not between 1 and 3 then
    raise exception 'Choisissez 1 à 3 artisans.' using errcode = '22023';
  end if;
  select array_agg(s.artisan_id) into v_ok
  from public.staff_project_selection(p_project_id) s
  where s.artisan_id = any (v_ids);
  if cardinality(coalesce(v_ok, '{}')) < cardinality(v_ids) then
    raise exception 'Un des artisans n''est plus disponible pour ce projet.' using errcode = '22023';
  end if;
  select pr.user_id, coalesce(nullif(btrim(app.scrub_contacts(pr.summary)), ''), t.label) as titre into p
  from public.projects pr left join public.trades t on t.code = pr.trade_code
  where pr.id = p_project_id;
  perform app.notify(p.user_id, 'nouvelle_selection', jsonb_build_object(
    'project_id', p_project_id,
    'titre', p.titre,
    'artisan_ids', to_jsonb(v_ids),
    'artisans', (select jsonb_agg(app.artisan_display_name(x)) from unnest(v_ids) x)
  ));
  perform app.audit('demande.nouvelle_selection', 'projects', p_project_id,
    jsonb_build_object('artisans', cardinality(v_ids)));
end;
$$;
revoke execute on function public.staff_send_selection(uuid, uuid[]) from public, anon;
grant execute on function public.staff_send_selection(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Mois offert de démarrage : plus accordé (décision du 17/12/2026, appel retiré du webhook)
-- ---------------------------------------------------------------------------
comment on function public.grant_starter_month(text, timestamptz) is
  'Plus appelée depuis le lot 117 (ADR 0501) : le mois offert de démarrage n''est plus accordé.';
