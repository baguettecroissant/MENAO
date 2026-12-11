-- Secrétaire sur la ligne de l'artisan, lot 4 (F-277, ADR 0473) : urgences, SMS et démarchage.
--
-- Réglages de la maquette validée : première phrase modifiable, « Me passer les urgences » (vers
-- un portable choisi, sinon la ligne renvoyée), « SMS de confirmation au client », « Écarter le
-- démarchage », « Annoncer quand c'est fermé ». Activés par défaut.
--
-- Urgence pendant un vrai appel : la secrétaire enregistre le message urgent, puis l'outil natif
-- `transferCall` de Vapi demande la destination au serveur (« transfer-destination-request ») ;
-- transfert « warm » (`warm-transfer-experimental`) : le client patiente, l'artisan entend la
-- phrase d'urgence, et s'il ne décroche pas la secrétaire reprend le client (plan de repli).
-- Anti-boucle : l'artisan qui ne décroche pas renvoie l'appel vers MENAO ; un appel revenu par le
-- renvoi de sa ligne dans les 90 s qui suivent le transfert (même appelant, ou un numéro MENAO
-- présenté par le transfert) n'est pas pris (`transfert_retour`). Transfert impossible ou sans
-- réponse : SMS d'urgence à l'artisan (une fois par appel).
--
-- SMS de confirmation au client après un message ou un rendez-vous : un seul par appel, sur un
-- portable français, journalisé sans numéro (`secretary_sms`). Démarchage : l'appel est écourté,
-- aucun message ni notification, et ses secondes ne sont pas décomptées (`voice_usage.screened`).

-- ---------------------------------------------------------------------------
-- Réglages
-- ---------------------------------------------------------------------------
alter table public.secretary_settings
  -- Première phrase au téléphone ; vide : « <entreprise>, bonjour ! Ici <voix>. … » (@menao/core).
  add column greeting text check (char_length(greeting) between 1 and 200),
  add column transfer_urgent boolean not null default true,
  -- Portable où passer les urgences ; vide : la ligne renvoyée (`forward_line`).
  add column urgent_phone text check (urgent_phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column sms_caller boolean not null default true,
  add column screen_spam boolean not null default true,
  add column announce_closed boolean not null default true;

-- ---------------------------------------------------------------------------
-- Transferts d'urgence (un par appel)
-- ---------------------------------------------------------------------------
create table public.secretary_transfers (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  call_id text not null unique check (char_length(call_id) between 1 and 100),
  -- Numéro de l'appelant (vide s'il est masqué) : reconnaît l'appel revenu par le renvoi.
  caller_phone text check (caller_phone ~ '^\+[1-9][0-9]{7,14}$'),
  destination text not null check (destination ~ '^\+[1-9][0-9]{7,14}$'),
  -- Phrase dite à l'artisan quand il décroche, et SMS envoyé si le transfert n'aboutit pas.
  brief text not null check (char_length(brief) between 1 and 400),
  sms_text text not null check (char_length(sms_text) between 1 and 160),
  status text not null default 'prevu' check (status in ('prevu', 'lance', 'abouti', 'echec')),
  launched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index secretary_transfers_loop_idx on public.secretary_transfers (artisan_id, launched_at desc)
  where status = 'lance';
alter table public.secretary_transfers enable row level security;
revoke all on public.secretary_transfers from anon;
-- Écriture par le serveur seulement (fonctions voice_secretary_transfer_*) ; lecture par l'équipe.
create policy "secretary_transfers : lecture par l'équipe MENAO"
  on public.secretary_transfers for select to authenticated
  using ((select app.is_staff()));

-- ---------------------------------------------------------------------------
-- SMS envoyés par la secrétaire (un par appel et par destinataire), sans numéro
-- ---------------------------------------------------------------------------
create table public.secretary_sms (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  call_id text not null check (char_length(call_id) between 1 and 100),
  recipient text not null check (recipient in ('appelant', 'artisan')),
  kind text not null check (kind in ('message', 'rendez_vous', 'urgence')),
  status text not null default 'en_cours' check (status in ('en_cours', 'envoye', 'echec')),
  created_at timestamptz not null default now(),
  unique (call_id, recipient)
);
create index secretary_sms_artisan_idx on public.secretary_sms (artisan_id, created_at desc);
alter table public.secretary_sms enable row level security;
revoke all on public.secretary_sms from anon;
create policy "secretary_sms : lecture par l'artisan"
  on public.secretary_sms for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()));
create policy "secretary_sms : lecture par l'équipe MENAO"
  on public.secretary_sms for select to authenticated
  using ((select app.is_staff()));

-- ---------------------------------------------------------------------------
-- Démarchages écartés (compteur de l'artisan, minutes non décomptées)
-- ---------------------------------------------------------------------------
create table public.secretary_spam_calls (
  call_id text primary key check (char_length(call_id) between 1 and 100),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index secretary_spam_calls_artisan_idx on public.secretary_spam_calls (artisan_id, created_at desc);
alter table public.secretary_spam_calls enable row level security;
revoke all on public.secretary_spam_calls from anon;
create policy "secretary_spam_calls : lecture par l'artisan"
  on public.secretary_spam_calls for select to authenticated
  using (artisan_id = (select app.my_manager_artisan_id()));
create policy "secretary_spam_calls : lecture par l'équipe MENAO"
  on public.secretary_spam_calls for select to authenticated
  using ((select app.is_staff()));

-- Appel de démarchage : compté pour le suivi, avec 0 seconde décomptée.
alter table public.voice_usage add column screened boolean not null default false;

-- Purge : transferts (phrase et SMS d'urgence) après 30 jours, journal des SMS après 13 mois.
create function app.purge_secretary_call_logs()
returns integer
language sql
security definer
set search_path = ''
as $$
  with t as (delete from public.secretary_transfers where created_at < now() - interval '30 days' returning 1),
  s as (delete from public.secretary_sms where created_at < now() - interval '13 months' returning 1)
  select ((select count(*) from t) + (select count(*) from s))::int
$$;
revoke execute on function app.purge_secretary_call_logs() from public, anon, authenticated;
select cron.schedule('menao-purge-secretaire-transferts-sms', '40 3 * * *', 'select app.purge_secretary_call_logs()');

-- ---------------------------------------------------------------------------
-- Réglages (patron ou chef d'équipe) : les nouveaux réglages en plus, facultatifs
-- ---------------------------------------------------------------------------
-- Les appels à quatre ou cinq arguments gardent les autres réglages. Argument absent (null) : le
-- réglage est gardé ; `p_greeting` ou `p_urgent_phone` vide : remis par défaut.
drop function public.save_secretary_settings(text, boolean, int, text, text);
create function public.save_secretary_settings(
  p_display_name text,
  p_can_book boolean,
  p_visit_minutes int,
  p_instructions text,
  p_voice text default null,
  p_greeting text default null,
  p_transfer_urgent boolean default null,
  p_urgent_phone text default null,
  p_sms_caller boolean default null,
  p_screen_spam boolean default null,
  p_announce_closed boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_artisan_id();
  v_greeting text := nullif(btrim(regexp_replace(coalesce(p_greeting, ''), '\s+', ' ', 'g')), '');
  v_phone text := nullif(btrim(coalesce(p_urgent_phone, '')), '');
begin
  if v_artisan is null then
    raise exception 'Réservé aux artisans' using errcode = '42501';
  end if;
  if p_visit_minutes not in (30, 60, 90, 120) then
    raise exception 'Durée de rendez-vous invalide.' using errcode = '22023';
  end if;
  if p_voice is not null and p_voice not in ('claire', 'lucie', 'marcel', 'alexandre') then
    raise exception 'Voix inconnue.' using errcode = '22023';
  end if;
  if char_length(v_greeting) > 200 then
    raise exception 'La première phrase est trop longue (200 caractères au plus).' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Le numéro pour les urgences n''est pas valide.' using errcode = '22023';
  end if;
  if exists (select 1 from public.secretary_numbers n where n.e164 = v_phone) then
    raise exception 'Indiquez votre propre portable, pas un numéro de la secrétaire.' using errcode = '22023';
  end if;
  insert into public.secretary_settings (artisan_id, display_name, can_book, visit_minutes, instructions, voice,
    greeting, transfer_urgent, urgent_phone, sms_caller, screen_spam, announce_closed)
  values (
    v_artisan, nullif(btrim(left(coalesce(p_display_name, ''), 80)), ''), coalesce(p_can_book, true),
    p_visit_minutes, nullif(btrim(left(coalesce(p_instructions, ''), 600)), ''), coalesce(p_voice, 'claire'),
    v_greeting, coalesce(p_transfer_urgent, true), v_phone, coalesce(p_sms_caller, true),
    coalesce(p_screen_spam, true), coalesce(p_announce_closed, true)
  )
  on conflict (artisan_id) do update set
    display_name = excluded.display_name,
    can_book = excluded.can_book,
    visit_minutes = excluded.visit_minutes,
    instructions = excluded.instructions,
    voice = coalesce(p_voice, public.secretary_settings.voice),
    greeting = case when p_greeting is null then public.secretary_settings.greeting else v_greeting end,
    transfer_urgent = coalesce(p_transfer_urgent, public.secretary_settings.transfer_urgent),
    urgent_phone = case when p_urgent_phone is null then public.secretary_settings.urgent_phone else v_phone end,
    sms_caller = coalesce(p_sms_caller, public.secretary_settings.sms_caller),
    screen_spam = coalesce(p_screen_spam, public.secretary_settings.screen_spam),
    announce_closed = coalesce(p_announce_closed, public.secretary_settings.announce_closed),
    updated_at = now();
end;
$$;
revoke execute on function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean)
  from public, anon;
grant execute on function public.save_secretary_settings(text, boolean, int, text, text, text, boolean, text, boolean, boolean, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Contexte de l'appel : réglages du lot 4 et absences à venir (ouvert ou fermé)
-- ---------------------------------------------------------------------------
-- Les numéros (ligne, portable des urgences) ne quittent jamais le serveur : ils servent à savoir
-- si une urgence peut être passée (`secretaryUrgentDestination` de @menao/core), jamais aux
-- variables de l'appel.
create or replace function public.voice_secretary_context(p_artisan_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'artisan_id', a.id,
    'entreprise', coalesce(s.display_name, a.nom_commercial, a.raison_sociale),
    'metiers', coalesce((
      select string_agg(t.label, ', ' order by t.sort_order)
      from public.artisan_trades at join public.trades t on t.code = at.trade_code
      where at.artisan_id = a.id
    ), ''),
    'zone', case
      when a.zone_mode = 'rayon' then concat(
        'dans un rayon de ', a.radius_km, ' kilomètres autour de ',
        coalesce(substring(a.base_label from '[0-9]{5}\s+(.+)$'), 'son adresse'))
      when a.zone_mode = 'france' then 'dans toute la France'
      when a.zone_mode = 'departements' then coalesce('dans les départements suivants : ' || (
        select string_agg(d.nom, ', ' order by d.nom)
        from public.artisan_territories t join public.departements d on d.code = t.departement_code
        where t.artisan_id = a.id
      ), '')
      when a.zone_mode = 'regions' then coalesce('dans les régions suivantes : ' || (
        select string_agg(r.nom, ', ' order by r.nom)
        from public.artisan_territories t join public.regions r on r.code = t.region_code
        where t.artisan_id = a.id
      ), '')
      else coalesce((
        select string_agg(z.nom, ', ' order by z.nom) from public.artisan_zones z where z.artisan_id = a.id
      ), '')
    end,
    'horaires', coalesce((
      select jsonb_agg(jsonb_build_object('jour', h.weekday, 'debut', to_char(h.start_time, 'HH24:MI'),
        'fin', to_char(h.end_time, 'HH24:MI')) order by h.weekday, h.start_time)
      from public.artisan_hours h where h.artisan_id = a.id
    ), '[]'::jsonb),
    'absences', coalesce((
      select jsonb_agg(jsonb_build_object('debut', x.starts_on, 'fin', x.ends_on) order by x.starts_on)
      from public.artisan_absences x
      where x.artisan_id = a.id and x.ends_on >= (now() at time zone 'Europe/Paris')::date
    ), '[]'::jsonb),
    'consignes', s.instructions,
    'rendez_vous', coalesce(s.can_book, true),
    'duree_visite', coalesce(s.visit_minutes, 60),
    'voix', coalesce(s.voice, 'claire'),
    'accueil', s.greeting,
    'urgences', coalesce(s.transfer_urgent, true),
    'numero_urgence', s.urgent_phone,
    'ligne', s.forward_line,
    'mode_renvoi', s.forward_mode,
    'sms', coalesce(s.sms_caller, true),
    'filtre', coalesce(s.screen_spam, true),
    'annonce_ferme', coalesce(s.announce_closed, true),
    'droits', app.artisan_agents(a.id)
  )
  from public.artisans a
  left join public.secretary_settings s on s.artisan_id = a.id
  where a.id = p_artisan_id and a.status = 'valide'
$$;

-- ---------------------------------------------------------------------------
-- Artisan d'un appel : l'appel revenu d'un transfert d'urgence n'est pas pris (anti-boucle)
-- ---------------------------------------------------------------------------
-- Comme au lot 2 (ADR 0471), plus : un appel qui arrive pour un artisan dans les 90 s qui suivent
-- un transfert d'urgence lancé, avec le même appelant ou un numéro MENAO comme appelant, vient de
-- ce transfert (l'artisan n'a pas décroché et sa ligne renvoie vers MENAO) : `transfert_retour`.
create or replace function public.voice_secretary_resolve(p_called text, p_forwarded text, p_caller text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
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

  if v_artisan is not null and exists (
    select 1 from public.secretary_transfers t
    where t.artisan_id = v_artisan and t.status = 'lance'
      and t.launched_at > now() - interval '90 seconds'
      and (v_caller_menao or (v_caller <> '' and t.caller_phone = v_caller))
  ) then
    return jsonb_build_object('statut', 'transfert_retour');
  end if;
  if v_via = 'renvoi' and v_caller_menao then
    return jsonb_build_object('statut', 'verification');
  end if;
  if v_artisan is null then
    return jsonb_build_object('statut', 'non_attribue');
  end if;

  if not app.secretary_line_included(v_artisan) then
    return jsonb_build_object('statut', 'non_inclus');
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = v_artisan;
  if found and v_settings.paused then
    return jsonb_build_object('statut', 'pause');
  end if;

  return jsonb_build_object(
    'statut', 'ok',
    'artisan_id', v_artisan,
    'via', v_via,
    'contexte', public.voice_secretary_context(v_artisan)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Urgences (Edge Function voice-assistant, rôle service)
-- ---------------------------------------------------------------------------
-- Portable de l'artisan pour le SMS d'urgence : le portable des urgences, sa ligne, sinon le
-- téléphone de son profil ; un portable français seulement.
create function app.secretary_urgent_sms_phone(p_artisan_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.phone from (
    select s.urgent_phone as phone, 1 as rank from public.secretary_settings s where s.artisan_id = p_artisan_id
    union all
    select s.forward_line, 2 from public.secretary_settings s where s.artisan_id = p_artisan_id
    union all
    select pr.phone, 3 from public.artisans a join public.profiles pr on pr.user_id = a.user_id
    where a.id = p_artisan_id
  ) p
  where p.phone ~ '^\+33[67][0-9]{8}$'
  order by p.rank
  limit 1
$$;
revoke execute on function app.secretary_urgent_sms_phone(uuid) from public, anon, authenticated;

-- Urgence d'un vrai appel : numéro où la passer (même règle que `secretaryUrgentDestination` de
-- @menao/core, plus : jamais un numéro MENAO) et portable du SMS d'urgence. Transfert possible : il
-- est préparé (un seul par appel) avec la phrase pour l'artisan et le SMS de repli.
create function public.voice_secretary_transfer_prepare(
  p_artisan_id uuid,
  p_call_id text,
  p_caller text,
  p_brief text,
  p_sms_text text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.secretary_settings;
  v_caller text := case when btrim(coalesce(p_caller, '')) ~ '^\+[1-9][0-9]{7,14}$' then btrim(p_caller) end;
  v_destination text;
  v_existing public.secretary_transfers;
begin
  if coalesce(p_call_id, '') = '' or coalesce(btrim(p_brief), '') = '' or coalesce(btrim(p_sms_text), '') = '' then
    raise exception 'Appel, phrase ou SMS manquant.' using errcode = '22023';
  end if;
  if not app.secretary_line_included(p_artisan_id) then
    return jsonb_build_object('transfert', null, 'sms', null);
  end if;
  select * into v_settings from public.secretary_settings where artisan_id = p_artisan_id;
  if coalesce(v_settings.transfer_urgent, true) then
    v_destination := coalesce(v_settings.urgent_phone, v_settings.forward_line);
  end if;
  if v_destination = v_caller
     or (v_destination = v_settings.forward_line and v_settings.forward_mode = 'toujours')
     or exists (select 1 from public.secretary_numbers n where n.e164 = v_destination) then
    v_destination := null;
  end if;
  if v_destination is not null then
    insert into public.secretary_transfers (artisan_id, call_id, caller_phone, destination, brief, sms_text)
    values (p_artisan_id, left(p_call_id, 100), v_caller, v_destination, left(btrim(p_brief), 400),
      left(btrim(p_sms_text), 160))
    on conflict (call_id) do nothing;
    select * into v_existing from public.secretary_transfers where call_id = left(p_call_id, 100);
    if v_existing.artisan_id <> p_artisan_id or v_existing.status <> 'prevu' then
      v_destination := null;
    end if;
  end if;
  return jsonb_build_object('transfert', v_destination, 'sms', app.secretary_urgent_sms_phone(p_artisan_id));
end;
$$;
revoke execute on function public.voice_secretary_transfer_prepare(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_transfer_prepare(uuid, text, text, text, text) to service_role;

-- Destination demandée par Vapi (outil transferCall) : le transfert préparé pendant l'appel, dans
-- les 15 minutes ; marqué lancé (point de départ de l'anti-boucle). Null s'il n'y en a pas.
create function public.voice_secretary_transfer_launch(p_artisan_id uuid, p_call_id text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  update public.secretary_transfers
  set status = 'lance', launched_at = coalesce(launched_at, now()), updated_at = now()
  where call_id = p_call_id and artisan_id = p_artisan_id and status in ('prevu', 'lance')
    and created_at > now() - interval '15 minutes'
  returning jsonb_build_object('destination', destination, 'phrase', brief)
$$;
revoke execute on function public.voice_secretary_transfer_launch(uuid, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_transfer_launch(uuid, text) to service_role;

-- Fin de l'appel : transfert abouti ou non. Non abouti (pas décroché, annulé, jamais lancé) :
-- renvoie le SMS d'urgence et le portable de l'artisan, une seule fois.
create function public.voice_secretary_transfer_finish(p_call_id text, p_connected boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transfer public.secretary_transfers;
begin
  update public.secretary_transfers
  set status = case when coalesce(p_connected, false) and status = 'lance' then 'abouti' else 'echec' end,
    updated_at = now()
  where call_id = p_call_id and status in ('prevu', 'lance')
  returning * into v_transfer;
  if not found then
    return null;
  end if;
  if v_transfer.status = 'abouti' then
    return jsonb_build_object('statut', 'abouti');
  end if;
  return jsonb_build_object(
    'statut', 'echec',
    'artisan_id', v_transfer.artisan_id,
    'sms', app.secretary_urgent_sms_phone(v_transfer.artisan_id),
    'texte', v_transfer.sms_text
  );
end;
$$;
revoke execute on function public.voice_secretary_transfer_finish(text, boolean) from public, anon, authenticated;
grant execute on function public.voice_secretary_transfer_finish(text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- SMS (Edge Function voice-assistant, rôle service) : un par appel et par destinataire
-- ---------------------------------------------------------------------------
-- Réservation avant l'envoi : SMS au client seulement si l'artisan l'a laissé activé ; au plus
-- 300 SMS de la secrétaire par mois et par artisan (garde-fou, [À VALIDER] : décompte dans les
-- SMS inclus de la formule). Vrai : le SMS peut partir.
create function public.voice_secretary_sms_claim(
  p_artisan_id uuid,
  p_call_id text,
  p_recipient text,
  p_kind text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if coalesce(p_recipient, '') not in ('appelant', 'artisan')
     or coalesce(p_kind, '') not in ('message', 'rendez_vous', 'urgence')
     or coalesce(p_call_id, '') = '' then
    raise exception 'SMS inconnu' using errcode = '22023';
  end if;
  if p_recipient = 'appelant' and not coalesce(
    (select s.sms_caller from public.secretary_settings s where s.artisan_id = p_artisan_id), true
  ) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('secretaire-sms:' || p_artisan_id::text, 0));
  if (
    select count(*) from public.secretary_sms m
    where m.artisan_id = p_artisan_id and m.status <> 'echec'
      and m.created_at >= (app.paris_month(now())::timestamp at time zone 'Europe/Paris')
  ) >= 300 then
    return false;
  end if;
  insert into public.secretary_sms (artisan_id, call_id, recipient, kind)
  values (p_artisan_id, left(p_call_id, 100), p_recipient, p_kind)
  on conflict (call_id, recipient) do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;
revoke execute on function public.voice_secretary_sms_claim(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_sms_claim(uuid, text, text, text) to service_role;

create function public.voice_secretary_sms_done(p_call_id text, p_recipient text, p_sent boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.secretary_sms set status = case when p_sent then 'envoye' else 'echec' end
  where call_id = p_call_id and recipient = p_recipient and status = 'en_cours'
$$;
revoke execute on function public.voice_secretary_sms_done(text, text, boolean) from public, anon, authenticated;
grant execute on function public.voice_secretary_sms_done(text, text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- Démarchage (Edge Function voice-assistant, rôle service)
-- ---------------------------------------------------------------------------
-- Appel écarté comme démarchage, si l'artisan a laissé le filtre activé. Vrai : écarté. La fiche
-- de l'appel (F-276, `secretary_calls`) est créée ou passe en « démarchage » (rang des issues) :
-- compteur « Démarchages écartés » de la semaine.
create function public.voice_secretary_screen(
  p_artisan_id uuid,
  p_call_id text,
  p_channel text default 'telephone'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(p_call_id, '') = '' then
    raise exception 'Appel inconnu' using errcode = '22023';
  end if;
  if not coalesce(
    (select s.screen_spam from public.secretary_settings s where s.artisan_id = p_artisan_id), true
  ) then
    return false;
  end if;
  if not exists (select 1 from public.artisans a where a.id = p_artisan_id) then
    return false;
  end if;
  insert into public.secretary_spam_calls (call_id, artisan_id) values (left(p_call_id, 100), p_artisan_id)
  on conflict (call_id) do nothing;
  insert into public.secretary_calls as c (artisan_id, call_id, channel, outcome)
  values (p_artisan_id, left(p_call_id, 100),
    case when p_channel = 'essai' then 'essai' else 'telephone' end, 'demarchage')
  on conflict (call_id) do update set
    outcome = case when app.secretary_outcome_rank('demarchage') > app.secretary_outcome_rank(c.outcome)
      then 'demarchage' else c.outcome end
  where c.artisan_id = excluded.artisan_id;
  return true;
end;
$$;
revoke execute on function public.voice_secretary_screen(uuid, text, text) from public, anon, authenticated;
grant execute on function public.voice_secretary_screen(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Minutes : un appel de démarchage écarté n'est pas décompté
-- ---------------------------------------------------------------------------
-- Même fonction qu'au lot 1 des agents IA (ADR 0235), signature inchangée : l'appel de la
-- secrétaire marqué démarchage (`secretary_spam_calls`) est enregistré avec 0 seconde et
-- `screened` vrai.
create or replace function public.voice_record_usage(
  p_artisan_id uuid,
  p_call_id text,
  p_seconds int,
  p_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := app.paris_month(now());
  v_state jsonb;
  v_included int;
  v_before int;
  v_after int;
  v_overflow int;
  v_user uuid;
  v_remaining int;
  v_screened boolean;
  v_seconds int;
begin
  if p_seconds is null or p_seconds < 0 then
    raise exception 'Durée invalide' using errcode = '22023';
  end if;
  if exists (select 1 from public.voice_usage where call_id = p_call_id) then
    return app.artisan_agents(p_artisan_id);
  end if;
  v_screened := p_agent = 'secretaire' and exists (
    select 1 from public.secretary_spam_calls c where c.call_id = p_call_id and c.artisan_id = p_artisan_id
  );
  v_seconds := case when v_screened then 0 else least(p_seconds, 86400) end;
  v_state := app.artisan_agents(p_artisan_id);
  v_included := (v_state ->> 'secondes_incluses')::int;
  v_before := (v_state ->> 'secondes_utilisees')::int;
  insert into public.voice_usage (artisan_id, call_id, agent, seconds, month, screened)
  values (p_artisan_id, p_call_id, p_agent, v_seconds, v_month, v_screened);
  if v_screened then
    return v_state;
  end if;
  v_after := v_before + v_seconds;
  v_overflow := greatest(v_after - v_included, 0) - greatest(v_before - v_included, 0);
  if v_overflow > 0 then
    insert into public.voice_credits (artisan_id, seconds, reason, reference)
    values (p_artisan_id, -v_overflow, 'consommation', p_call_id);
  end if;

  v_state := app.artisan_agents(p_artisan_id);
  v_remaining := (v_state ->> 'secondes_restantes')::int;
  select a.user_id into v_user from public.artisans a where a.id = p_artisan_id;
  if v_included > 0 and v_after >= v_included * 0.8 and v_remaining > 0 then
    insert into public.voice_alerts (artisan_id, month, level) values (p_artisan_id, v_month, '80')
    on conflict do nothing;
    if found then
      perform app.notify(v_user, 'agents_minutes_80', jsonb_build_object(
        'minutes_restantes', v_remaining / 60, 'minutes_incluses', v_included / 60
      ));
    end if;
  end if;
  if v_remaining = 0 and (v_included > 0 or v_overflow > 0) then
    insert into public.voice_alerts (artisan_id, month, level) values (p_artisan_id, v_month, '100')
    on conflict do nothing;
    if found then
      perform app.notify(v_user, 'agents_minutes_epuisees', jsonb_build_object(
        'minutes_incluses', v_included / 60
      ));
    end if;
  end if;
  return v_state;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fiche d'un appel (F-276) : « Transfert vers vous » et « SMS au client »
-- ---------------------------------------------------------------------------
-- Patron et chef d'équipe : l'état du transfert d'urgence et des SMS d'un de leurs appels, sans
-- numéro ni résumé (le détail des transferts reste lu par l'équipe MENAO seulement). Null si
-- l'appel n'est pas le leur.
create function public.secretary_call_relay(p_call_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'transfert', (select t.status from public.secretary_transfers t
      where t.call_id = c.call_id and t.artisan_id = c.artisan_id),
    'sms_appelant', (select s.status from public.secretary_sms s
      where s.call_id = c.call_id and s.artisan_id = c.artisan_id and s.recipient = 'appelant'),
    'sms_artisan', (select s.status from public.secretary_sms s
      where s.call_id = c.call_id and s.artisan_id = c.artisan_id and s.recipient = 'artisan')
  )
  from public.secretary_calls c
  where c.call_id = p_call_id and c.artisan_id = (select app.my_manager_artisan_id())
$$;
revoke execute on function public.secretary_call_relay(text) from public, anon;
grant execute on function public.secretary_call_relay(text) to authenticated;
