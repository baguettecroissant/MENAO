-- F-285, lot 111 B (ADR 0480) : « Mon client ». L'artisan chiffre aussi ses propres clients, sans
-- demande MENAO ni compte pour le client : carnet de clients, chantier d'origine « client »,
-- devis envoyé par un lien sécurisé (suivi d'ouverture), signé ou refusé sans compte, relances
-- réglables. Le chantier reste le même : transition_chantier(), journal, fiche, éditeur.

-- ---------------------------------------------------------------------------------------------
-- Droits des formules : clients professionnels (SIREN) en Premium et Ultimate (décision du 14/12).
-- ---------------------------------------------------------------------------------------------
update public.plans
set limites = jsonb_set(coalesce(limites, '{}'::jsonb), '{agents,clients_pro}',
  to_jsonb(code in ('premium', 'entreprise')), true);

-- ---------------------------------------------------------------------------------------------
-- Carnet de clients de l'artisan. Visible par l'entreprise seule (patron et gérants).
-- ---------------------------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  kind text not null default 'particulier' check (kind in ('particulier', 'pro')),
  -- Particulier : son nom. Professionnel : la personne à contacter.
  first_name text check (char_length(first_name) <= 80),
  last_name text check (char_length(last_name) <= 80),
  company_name text check (char_length(company_name) <= 160),
  siren text check (siren ~ '^[0-9]{9}$'),
  vat_number text check (char_length(vat_number) <= 20),
  email text check (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text check (char_length(phone) <= 20),
  -- Adresse de facturation (celle du chantier se saisit sur le chantier).
  adresse text check (char_length(adresse) <= 300),
  code_postal text check (char_length(code_postal) <= 10),
  ville_nom text check (char_length(ville_nom) <= 100),
  notes text check (char_length(notes) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_identite check (
    (kind = 'particulier' and coalesce(btrim(first_name), '') || coalesce(btrim(last_name), '') <> ''
      and company_name is null and siren is null and vat_number is null)
    or (kind = 'pro' and coalesce(btrim(company_name), '') <> '')
  )
);
create index clients_artisan_idx on public.clients (artisan_id, archived_at);
create trigger clients_set_updated_at before update on public.clients
  for each row execute function app.set_updated_at();
alter table public.clients enable row level security;
create policy "clients : lecture par l'entreprise" on public.clients for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) or (select app.is_staff()));
-- Écritures par les fonctions artisan_save_client et artisan_archive_client seulement.
revoke insert, update, delete on public.clients from anon, authenticated;

/** Nom affiché d'un client du carnet : l'entreprise, sinon prénom et nom. */
create function app.client_display_name(p_client_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(cl.company_name), ''),
    nullif(btrim(concat_ws(' ', cl.first_name, cl.last_name)), ''))
  from public.clients cl where cl.id = p_client_id
$$;
revoke execute on function app.client_display_name(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Chantier d'origine « client » : ni demande, ni projet, ni particulier connecté ; un client du
-- carnet à la place. Un chantier MENAO garde ses trois liens, comme avant.
-- ---------------------------------------------------------------------------------------------
alter table public.chantiers
  add column origin text not null default 'menao' check (origin in ('menao', 'client')),
  add column client_id uuid references public.clients (id) on delete restrict,
  alter column project_id drop not null,
  alter column request_id drop not null,
  alter column particulier_id drop not null,
  add constraint chantiers_origine check (
    (origin = 'menao' and project_id is not null and request_id is not null
      and particulier_id is not null and client_id is null)
    or (origin = 'client' and client_id is not null and project_id is null and request_id is null
      and particulier_id is null)
  );
create index chantiers_client_idx on public.chantiers (client_id) where client_id is not null;

create or replace function app.chantiers_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'demande_envoyee' then
      raise exception 'Un chantier commence à l''état demande_envoyee' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status is distinct from old.status
     and coalesce(current_setting('menao.transition_chantier', true), '') <> 'on' then
    raise exception 'L''état d''un chantier ne change que par transition_chantier()' using errcode = '42501';
  end if;
  if (new.project_id, new.request_id, new.artisan_id, new.particulier_id, new.origin, new.client_id)
     is distinct from (old.project_id, old.request_id, old.artisan_id, old.particulier_id, old.origin, old.client_id) then
    raise exception 'Les parties d''un chantier ne changent pas' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Le chantier d'un client du carnet passe directement à l'étape du devis.
insert into public.chantier_transitions (from_status, event, to_status)
values ('demande_envoyee', 'chantier_client', 'rdv_planifie');

-- Une notification sans destinataire (chantier « client » : pas de particulier connecté) n'est
-- pas créée ; le client du carnet est prévenu par e-mail (app.enqueue_client_quote_email).
create or replace function app.notify(p_user_id uuid, p_type public.notification_type, p_data jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, data)
  select p_user_id, p_type, jsonb_strip_nulls(coalesce(p_data, '{}'::jsonb))
  where p_user_id is not null
$$;

-- ---------------------------------------------------------------------------------------------
-- Liens sécurisés du devis : jeton aléatoire, seule son empreinte est gardée. Suivi d'ouverture
-- (première ouverture, dernière, nombre), rien de plus.
-- ---------------------------------------------------------------------------------------------
create table public.quote_links (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  token_hash text not null unique,
  channel text not null check (channel in ('email', 'lien')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  opened_at timestamptz,
  last_opened_at timestamptz,
  open_count integer not null default 0 check (open_count >= 0)
);
create index quote_links_quote_idx on public.quote_links (quote_id);
alter table public.quote_links enable row level security;
create policy "quote_links : lecture par l'entreprise" on public.quote_links for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) or (select app.is_staff()));
revoke insert, update, delete on public.quote_links from anon, authenticated;

/** Nouveau lien d'un devis envoyé ; renvoie le jeton (jamais gardé en clair). */
create function app.new_quote_link(p_quote_id uuid, p_channel text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.quote_links (quote_id, artisan_id, token_hash, channel)
  select q.id, q.artisan_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), p_channel
  from public.quotes q where q.id = p_quote_id;
  return v_token;
end;
$$;
revoke execute on function app.new_quote_link(uuid, text) from public, anon, authenticated;

/** Lien valide : jeton connu, non révoqué, devis envoyé d'un chantier « client ». */
create function app.quote_link_of(p_token text)
returns public.quote_links
language sql
stable
security definer
set search_path = ''
as $$
  select l.* from public.quote_links l
  join public.quotes q on q.id = l.quote_id
  join public.chantiers c on c.id = q.chantier_id
  where l.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
    and p_token ~ '^[0-9a-f]{64}$'
    and l.revoked_at is null
    and c.origin = 'client'
    and q.status <> 'brouillon'
$$;
revoke execute on function app.quote_link_of(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- E-mails au client du carnet : même file que les notifications (fonction notify), adressés au
-- client et non à un compte. Le jeton du lien n'est gardé que le temps de l'envoi.
-- ---------------------------------------------------------------------------------------------
alter table public.notifications
  add column client_id uuid references public.clients (id) on delete cascade,
  drop constraint notifications_destinataire,
  add constraint notifications_destinataire check (
    user_id is not null
    or ((ticket_id is not null or candidate_id is not null or client_id is not null) and channel = 'email')
  );
create index notifications_client_idx on public.notifications (client_id) where client_id is not null;

/**
 * Prépare l'e-mail du devis pour le client du carnet (envoi, relance, devis signé), avec un
 * nouveau lien. Rien sans adresse e-mail : l'artisan partage alors le lien lui-même.
 */
create function app.enqueue_client_quote_email(p_quote_id uuid, p_moment text, p_message text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.quotes;
  c public.chantiers;
  cl public.clients;
begin
  select * into q from public.quotes where id = p_quote_id;
  select * into c from public.chantiers where id = q.chantier_id;
  if c.client_id is null then
    return false;
  end if;
  select * into cl from public.clients where id = c.client_id;
  if cl.email is null then
    return false;
  end if;
  insert into public.notifications (client_id, type, channel, data)
  values (cl.id, 'devis_client', 'email', jsonb_strip_nulls(jsonb_build_object(
    'moment', p_moment,
    'lien', app.new_quote_link(q.id, 'email'),
    'quote_id', q.id,
    'chantier_id', c.id,
    'titre', c.title,
    'artisan', app.artisan_display_name(c.artisan_id),
    'numero', q.numero,
    'montant_ttc', q.total_ttc_cents,
    'date_fin', q.valid_until,
    'message', nullif(btrim(p_message), '')
  )));
  return true;
end;
$$;
revoke execute on function app.enqueue_client_quote_email(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Côté artisan : carnet, chantier pour un client, lien du devis, relances.
-- ---------------------------------------------------------------------------------------------

/**
 * Crée ou modifie un client du carnet. Client professionnel : formules Premium et Ultimate.
 * p_client : kind, first_name, last_name, company_name, siren, vat_number, email, phone,
 * adresse, code_postal, ville_nom, notes.
 */
create function public.artisan_save_client(p_client_id uuid, p_client jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_kind text := coalesce(p_client ->> 'kind', 'particulier');
  v_id uuid;
  v_email text := lower(nullif(btrim(p_client ->> 'email'), ''));
  v_siren text := nullif(regexp_replace(coalesce(p_client ->> 'siren', ''), '\s', '', 'g'), '');
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise' using errcode = '42501';
  end if;
  if p_client is null or jsonb_typeof(p_client) <> 'object' or v_kind not in ('particulier', 'pro') then
    raise exception 'Client invalide' using errcode = '22023';
  end if;
  if v_kind = 'pro' then
    perform app.plan_right_artisan(v_artisan, 'clients_pro');
  end if;
  if p_client_id is not null and not exists (
    select 1 from public.clients where id = p_client_id and artisan_id = v_artisan
  ) then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
  insert into public.clients as cl (id, artisan_id, kind, first_name, last_name, company_name, siren,
    vat_number, email, phone, adresse, code_postal, ville_nom, notes)
  values (coalesce(p_client_id, gen_random_uuid()), v_artisan, v_kind,
    nullif(btrim(p_client ->> 'first_name'), ''),
    nullif(btrim(p_client ->> 'last_name'), ''),
    case when v_kind = 'pro' then nullif(btrim(p_client ->> 'company_name'), '') end,
    case when v_kind = 'pro' then v_siren end,
    case when v_kind = 'pro'
      then nullif(upper(regexp_replace(coalesce(p_client ->> 'vat_number', ''), '\s', '', 'g')), '') end,
    v_email,
    nullif(btrim(p_client ->> 'phone'), ''),
    nullif(btrim(p_client ->> 'adresse'), ''),
    nullif(btrim(p_client ->> 'code_postal'), ''),
    nullif(btrim(p_client ->> 'ville_nom'), ''),
    nullif(btrim(p_client ->> 'notes'), ''))
  on conflict (id) do update set
    kind = excluded.kind, first_name = excluded.first_name, last_name = excluded.last_name,
    company_name = excluded.company_name, siren = excluded.siren, vat_number = excluded.vat_number,
    email = excluded.email, phone = excluded.phone, adresse = excluded.adresse,
    code_postal = excluded.code_postal, ville_nom = excluded.ville_nom, notes = excluded.notes
  where cl.artisan_id = v_artisan
  returning cl.id into v_id;
  return v_id;
exception
  when check_violation then
    raise exception 'Fiche client incomplète ou invalide (nom, e-mail, SIREN à 9 chiffres)' using errcode = '22023';
end;
$$;
revoke execute on function public.artisan_save_client(uuid, jsonb) from public, anon;
grant execute on function public.artisan_save_client(uuid, jsonb) to authenticated;

/** Range un client (il ne s'affiche plus dans le carnet) ou le ressort. */
create function public.artisan_archive_client(p_client_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.clients set archived_at = case when p_archived then coalesce(archived_at, now()) end
  where id = p_client_id and artisan_id = app.my_owned_artisan_id();
  if not found then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.artisan_archive_client(uuid, boolean) from public, anon;
grant execute on function public.artisan_archive_client(uuid, boolean) to authenticated;

/**
 * Carnet : clients de l'artisan avec leurs chantiers, le montant signé et la dernière activité.
 * Les clients venus par une demande MENAO s'y ajoutent (origine « menao », sans fiche à modifier).
 */
create function public.artisan_clients()
returns table (
  client_id uuid, origin text, kind text, display_name text, first_name text, last_name text,
  company_name text, siren text, vat_number text, email text, phone text, adresse text,
  code_postal text, ville_nom text, notes text, archived boolean, chantiers integer,
  signed_ttc_cents bigint, last_chantier_id uuid, last_activity_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (select app.my_owned_artisan_id() as artisan_id),
  stats as (
    select c.client_id, c.particulier_id, count(*)::int as n,
      coalesce(sum((select q.total_ttc_cents from public.quotes q
        where q.chantier_id = c.id and q.status = 'signe' order by q.version desc limit 1)), 0)::bigint as signed,
      (array_agg(c.id order by c.updated_at desc))[1] as last_id,
      max(c.updated_at) as last_at
    from public.chantiers c, mine
    where c.artisan_id = mine.artisan_id
    group by c.client_id, c.particulier_id
  )
  select cl.id, 'client', cl.kind, app.client_display_name(cl.id), cl.first_name, cl.last_name,
    cl.company_name, cl.siren, cl.vat_number, cl.email, cl.phone, cl.adresse, cl.code_postal,
    cl.ville_nom, cl.notes, cl.archived_at is not null, coalesce(s.n, 0), coalesce(s.signed, 0),
    s.last_id, greatest(cl.updated_at, s.last_at)
  from public.clients cl
  join mine on cl.artisan_id = mine.artisan_id
  left join stats s on s.client_id = cl.id
  union all
  -- Clients MENAO : prénom et nom seulement (coordonnées dans la fiche du chantier).
  select s.particulier_id, 'menao', 'particulier',
    nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.first_name, p.last_name,
    null, null, null, null, null, null, null, null, null, false, s.n, s.signed, s.last_id, s.last_at
  from stats s
  left join public.profiles p on p.user_id = s.particulier_id
  where s.particulier_id is not null
  order by 20 desc nulls last
$$;
revoke execute on function public.artisan_clients() from public, anon;
grant execute on function public.artisan_clients() to authenticated;

/**
 * Chantier pour un client du carnet : il passe directement à l'étape du devis (événement
 * « chantier_client », journalisé). Adresse du chantier : celle du client par défaut.
 */
create function public.artisan_create_client_chantier(
  p_client_id uuid, p_title text, p_adresse text default null, p_code_postal text default null,
  p_ville_nom text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  cl public.clients;
  v_title text := nullif(btrim(p_title), '');
  v_id uuid;
begin
  select * into cl from public.clients where id = p_client_id and artisan_id = v_artisan;
  if not found or v_artisan is null then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;
  if cl.archived_at is not null then
    raise exception 'Ce client est rangé : ressortez-le du carnet d''abord' using errcode = '22023';
  end if;
  if cl.kind = 'pro' then
    perform app.plan_right_artisan(v_artisan, 'clients_pro');
  end if;
  if v_title is null or char_length(v_title) > 300 then
    raise exception 'Donnez un titre au chantier (300 caractères au plus)' using errcode = '22023';
  end if;
  insert into public.chantiers (origin, client_id, artisan_id, title, adresse, code_postal, ville_nom)
  values ('client', cl.id, v_artisan, v_title,
    coalesce(nullif(btrim(p_adresse), ''), cl.adresse),
    coalesce(nullif(btrim(p_code_postal), ''), cl.code_postal),
    coalesce(nullif(btrim(p_ville_nom), ''), cl.ville_nom))
  returning id into v_id;
  perform public.transition_chantier(v_id, 'chantier_client', jsonb_build_object('client_id', cl.id));
  return v_id;
exception
  when check_violation then
    raise exception 'Adresse du chantier trop longue' using errcode = '22023';
end;
$$;
revoke execute on function public.artisan_create_client_chantier(uuid, text, text, text, text) from public, anon;
grant execute on function public.artisan_create_client_chantier(uuid, text, text, text, text) to authenticated;

/** Nouveau lien du devis envoyé, à copier ou partager par l'artisan (SMS, messagerie). */
create function public.artisan_quote_link(p_quote_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.quotes q join public.chantiers c on c.id = q.chantier_id
    where q.id = p_quote_id and q.artisan_id = app.my_owned_artisan_id()
      and c.origin = 'client' and q.status <> 'brouillon'
  ) then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  return app.new_quote_link(p_quote_id, 'lien');
end;
$$;
revoke execute on function public.artisan_quote_link(uuid) from public, anon;
grant execute on function public.artisan_quote_link(uuid) to authenticated;

/** Renvoie l'e-mail du devis au client (une fois par heure au plus). */
create function public.artisan_resend_quote_email(p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.quotes;
begin
  select q2.* into q from public.quotes q2 join public.chantiers c on c.id = q2.chantier_id
  where q2.id = p_quote_id and q2.artisan_id = app.my_owned_artisan_id() and c.origin = 'client';
  if not found then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  if q.status <> 'envoye' then
    raise exception 'Ce devis n''attend plus de réponse' using errcode = '22023';
  end if;
  if exists (select 1 from public.quote_links l where l.quote_id = q.id and l.channel = 'email'
             and l.created_at > now() - interval '1 hour') then
    raise exception 'E-mail déjà envoyé il y a moins d''une heure' using errcode = '22023';
  end if;
  if not app.enqueue_client_quote_email(q.id, 'envoi') then
    raise exception 'Ajoutez l''adresse e-mail du client dans votre carnet' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.artisan_resend_quote_email(uuid) from public, anon;
grant execute on function public.artisan_resend_quote_email(uuid) to authenticated;

-- Relances du devis réglables (au lieu de deux rappels fixes) : après N jours sans réponse
-- (0 : jamais), 3 jours avant la fin de validité, avec un mot de l'artisan pour son client.
alter table public.artisan_pricing_settings
  add column quote_reminder_days smallint not null default 3 check (quote_reminder_days between 0 and 30),
  add column quote_reminder_before_end boolean not null default true,
  add column quote_reminder_message text check (char_length(quote_reminder_message) <= 500);

create function public.artisan_set_quote_reminders(p_days integer, p_before_end boolean, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
begin
  if v_artisan is null then
    raise exception 'Réservé à l''entreprise' using errcode = '42501';
  end if;
  if p_days is null or p_days not between 0 and 30 or p_before_end is null then
    raise exception 'Relances invalides' using errcode = '22023';
  end if;
  if char_length(btrim(p_message)) > 500 then
    raise exception 'Message trop long (500 caractères au plus)' using errcode = '22023';
  end if;
  insert into public.artisan_pricing_settings (artisan_id, quote_reminder_days, quote_reminder_before_end,
    quote_reminder_message)
  values (v_artisan, p_days, p_before_end, nullif(btrim(p_message), ''))
  on conflict (artisan_id) do update set
    quote_reminder_days = excluded.quote_reminder_days,
    quote_reminder_before_end = excluded.quote_reminder_before_end,
    quote_reminder_message = excluded.quote_reminder_message;
end;
$$;
revoke execute on function public.artisan_set_quote_reminders(integer, boolean, text) from public, anon;
grant execute on function public.artisan_set_quote_reminders(integer, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Côté client, sans compte : le lien ouvre ce devis seulement. Fonctions ouvertes au public,
-- contrôlées par le jeton.
-- ---------------------------------------------------------------------------------------------

/**
 * Devis vu par le client du carnet : document figé à l'envoi, état, ce qu'il peut faire, et
 * l'artisan à joindre. Compte l'ouverture, sauf quand c'est l'entreprise qui regarde.
 */
create function public.client_quote_view(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  l public.quote_links;
  q public.quotes;
  c public.chantiers;
  v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  l := app.quote_link_of(p_token);
  if l.id is null then
    return null;
  end if;
  select * into q from public.quotes where id = l.quote_id;
  select * into c from public.chantiers where id = q.chantier_id;
  return jsonb_build_object(
    'document', q.document || jsonb_build_object('quote', (q.document -> 'quote') || jsonb_build_object(
      'status', q.status, 'signed_at', q.signed_at)),
    'quote_status', q.status,
    'chantier_status', c.status,
    'valid_until', q.valid_until,
    'expired', q.status = 'envoye' and q.valid_until < v_today,
    'can_answer', q.status = 'envoye' and c.status = 'devis_envoye' and q.valid_until >= v_today,
    -- Une version plus récente existe : ce lien montre l'ancienne.
    'superseded', exists (select 1 from public.quotes n where n.chantier_id = q.chantier_id and n.version > q.version
      and n.status <> 'brouillon'),
    'client_email', (select cl.email is not null from public.clients cl where cl.id = c.client_id),
    'artisan', (select jsonb_build_object(
        'name', app.artisan_display_name(a.id),
        'phone', ap.phone,
        'email', u.email::text)
      from public.artisans a
      left join public.profiles ap on ap.user_id = a.user_id
      left join auth.users u on u.id = a.user_id
      where a.id = c.artisan_id)
  );
end;
$$;
revoke execute on function public.client_quote_view(text) from public;
grant execute on function public.client_quote_view(text) to anon, authenticated;

/**
 * Ouverture du devis par le client : appelée par sa page une fois affichée dans un navigateur, pour
 * que les aperçus de lien des messageries ne comptent pas. Les ouvertures de l'artisan non plus.
 */
create function public.client_quote_opened(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.quote_links;
begin
  l := app.quote_link_of(p_token);
  if l.id is null or app.my_artisan_id() is not distinct from l.artisan_id then
    return;
  end if;
  update public.quote_links set
    opened_at = coalesce(opened_at, now()), last_opened_at = now(), open_count = open_count + 1
  where id = l.id;
end;
$$;
revoke execute on function public.client_quote_opened(text) from public;
grant execute on function public.client_quote_opened(text) to anon, authenticated;

/** Document du devis pour la signature (même forme que quote_document), par le lien. */
create function public.client_quote_document(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select q.document || jsonb_build_object('quote', (q.document -> 'quote') || jsonb_build_object(
    'status', q.status, 'signed_at', q.signed_at, 'signed_pdf_path', q.signed_pdf_path))
  from public.quotes q
  where q.id = (app.quote_link_of(p_token)).quote_id
$$;
revoke execute on function public.client_quote_document(text) from public;
grant execute on function public.client_quote_document(text) to anon, authenticated;

/**
 * Le client du carnet lance la signature (même procédure que dans l'espace MENAO). Sans adresse
 * e-mail dans le carnet, il donne la sienne, gardée sur sa fiche.
 */
create function public.client_start_signature(p_token text, p_consents jsonb, p_email text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.quote_links;
  q public.quotes;
  c public.chantiers;
  cl public.clients;
  r public.signature_requests;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_consent text;
  v_email text := lower(nullif(btrim(p_email), ''));
begin
  l := app.quote_link_of(p_token);
  if l.id is null then
    raise exception 'Lien introuvable ou expiré' using errcode = '42501';
  end if;
  select * into q from public.quotes where id = l.quote_id for update;
  select * into c from public.chantiers where id = q.chantier_id;
  if q.status <> 'envoye' or c.status <> 'devis_envoye' then
    raise exception 'Ce devis ne peut plus être signé' using errcode = '22023';
  end if;
  if q.valid_until < v_today then
    raise exception 'Ce devis n''est plus valable : demandez une nouvelle version à l''artisan'
      using errcode = '22023';
  end if;
  foreach v_consent in array array['document', 'cgu_prestataire', 'echeancier'] loop
    if jsonb_typeof(p_consents -> v_consent) is distinct from 'boolean'
       or not (p_consents ->> v_consent)::boolean then
      raise exception 'Cochez toutes les cases pour signer le devis' using errcode = '22023';
    end if;
  end loop;
  select * into cl from public.clients where id = c.client_id for update;
  if cl.email is null then
    if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_email) > 254 then
      raise exception 'Indiquez votre adresse e-mail pour recevoir le devis signé' using errcode = '22023';
    end if;
    update public.clients set email = v_email where id = cl.id returning * into cl;
  end if;

  select * into r from public.signature_requests where quote_id = q.id and status = 'en_attente';
  if not found then
    insert into public.signature_requests (quote_id, consents)
    values (q.id, jsonb_build_object(
      'acceptees_le', now(),
      'cases', jsonb_build_array('document', 'cgu_prestataire', 'echeancier'),
      'versions', coalesce(p_consents -> 'versions', '{}'::jsonb),
      'echeancier', q.payment_schedule,
      'par', 'lien'
    ))
    returning * into r;
  end if;

  return jsonb_build_object(
    'request_id', r.id,
    'quote_id', q.id,
    'signing_url', r.signing_url,
    'valid_until', q.valid_until,
    'signer', jsonb_build_object(
      'name', coalesce(nullif(btrim(concat_ws(' ', cl.first_name, cl.last_name)), ''), cl.company_name),
      'email', cl.email,
      'phone', cl.phone
    )
  );
end;
$$;
revoke execute on function public.client_start_signature(text, jsonb, text) from public;
grant execute on function public.client_start_signature(text, jsonb, text) to anon, authenticated;

/** Le client du carnet refuse le devis, avec un motif. */
create function public.client_refuse_quote(p_token text, p_reason public.quote_refusal_reason, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.quote_links;
  q public.quotes;
  v_comment text := nullif(btrim(p_comment), '');
begin
  l := app.quote_link_of(p_token);
  if l.id is null then
    raise exception 'Lien introuvable ou expiré' using errcode = '42501';
  end if;
  select * into q from public.quotes where id = l.quote_id for update;
  if q.status <> 'envoye'
     or (select status from public.chantiers where id = q.chantier_id) <> 'devis_envoye' then
    raise exception 'Ce devis n''attend plus de réponse' using errcode = '22023';
  end if;
  if p_reason is null then
    raise exception 'Choisissez un motif de refus' using errcode = '22023';
  end if;
  if char_length(v_comment) > 500 then
    raise exception 'Commentaire trop long (500 caractères au plus)' using errcode = '22023';
  end if;
  update public.quotes set status = 'refuse', responded_at = now(), refusal_reason = p_reason,
    client_message = v_comment
  where id = q.id;
  perform public.transition_chantier(q.chantier_id, 'devis_refuse', jsonb_build_object(
    'quote_id', q.id, 'numero', q.numero, 'motif', p_reason, 'message', v_comment, 'par', 'lien'));
end;
$$;
revoke execute on function public.client_refuse_quote(text, public.quote_refusal_reason, text) from public;
grant execute on function public.client_refuse_quote(text, public.quote_refusal_reason, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Fonctions existantes : un chantier « client » n'a ni demande ni particulier connecté.
-- ---------------------------------------------------------------------------------------------

/**
 * Fiche d'un chantier « client » dans la forme du détail d'une demande (artisan_request_detail),
 * pour que la fiche du chantier reste la même : client du carnet, adresse du chantier.
 */
create function app.client_chantier_request(p_chantier_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'status', 'acceptee', 'created_at', c.created_at, 'expires_at', c.created_at,
    'refusal_reason', null, 'callback_mode', 'des_que_possible', 'callback_from', null,
    'callback_to', null, 'message', null, 'description', '', 'summary', null, 'artisan_brief', null,
    'budget', null, 'hors_zone', false, 'autres_metiers', '[]'::jsonb, 'trade', null,
    'lieu_type', null, 'surface', null, 'rooms', '[]'::jsonb, 'work_types', '[]'::jsonb,
    'urgence', false, 'logement', null, 'date_mode', 'inconnue', 'date_souhaitee', null,
    'ville_nom', c.ville_nom, 'code_postal', c.code_postal, 'adresse', c.adresse,
    'lat', null, 'lon', null, 'photos', '[]'::jsonb,
    'client', jsonb_build_object(
      'first_name', coalesce(cl.first_name, cl.company_name),
      'last_name', case when cl.first_name is null and cl.last_name is null then null else cl.last_name end,
      'phone', cl.phone, 'email', cl.email, 'avatar_path', null),
    'chantier_id', c.id,
    'carnet', jsonb_build_object(
      'client_id', cl.id, 'kind', cl.kind, 'display_name', app.client_display_name(cl.id),
      'company_name', cl.company_name, 'siren', cl.siren),
    -- Suivi d'ouverture du dernier devis envoyé (tous ses liens).
    'liens', (
      select jsonb_build_object('quote_id', q.id, 'opened_at', min(l.opened_at),
        'last_opened_at', max(l.last_opened_at), 'open_count', coalesce(sum(l.open_count), 0))
      from public.quotes q left join public.quote_links l on l.quote_id = q.id
      where q.chantier_id = c.id and q.status <> 'brouillon'
      group by q.id, q.version order by q.version desc limit 1)
  )
  from public.chantiers c
  join public.clients cl on cl.id = c.client_id
  where c.id = p_chantier_id
$$;
revoke execute on function app.client_chantier_request(uuid) from public, anon, authenticated;

create or replace function public.artisan_chantier_detail(p_chantier_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(public.artisan_request_detail(c.request_id), app.client_chantier_request(c.id)) || jsonb_build_object(
    'origin', c.origin,
    'chantier', jsonb_build_object(
      'id', c.id,
      'status', c.status,
      'title', c.title,
      'created_at', c.created_at,
      'start_at', c.start_at,
      'cancelled_at', (select e.created_at from public.chantier_events e
                       where e.chantier_id = c.id and e.event = 'annulation'
                       order by e.created_at desc limit 1)
    ),
    'appointment', (select jsonb_build_object('starts_at', a.starts_at, 'status', a.status, 'notes', a.artisan_notes)
                    from public.appointments a where a.chantier_id = c.id
                    order by a.created_at desc limit 1)
  )
  from public.chantiers c
  where c.id = p_chantier_id and (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id))
$function$;

drop function public.artisan_chantiers();
create function public.artisan_chantiers()
 RETURNS TABLE(chantier_id uuid, request_id uuid, status chantier_status, title text, particulier_id uuid, client_first_name text, client_last_name text, adresse text, ville_nom text, code_postal text, appointment_at timestamp with time zone, created_at timestamp with time zone, start_at timestamp with time zone, trade_code text, photo_path text, request_photo_path text, works_end_at timestamp with time zone, origin text, client_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.request_id, c.status, c.title, c.particulier_id,
    coalesce(cp.first_name, cl.first_name, cl.company_name),
    coalesce(cp.last_name, case when cl.first_name is not null then cl.last_name end),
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
    (select max(w.ends_at) from public.chantier_work_slots w where w.chantier_id = c.id),
    c.origin, c.client_id
  from public.chantiers c
  left join public.profiles cp on cp.user_id = c.particulier_id
  left join public.clients cl on cl.id = c.client_id
  left join public.requests r on r.id = c.request_id
  left join public.projects p on p.id = r.project_id
  where (c.artisan_id = app.my_artisan_id() and app.can_see_chantier(c.id, c.artisan_id))
  order by c.created_at desc
$function$;
revoke execute on function public.artisan_chantiers() from public, anon;
grant execute on function public.artisan_chantiers() to authenticated;

create or replace function public.artisan_quotes()
 RETURNS TABLE(quote_id uuid, chantier_id uuid, status quote_status, version smallint, numero text, total_ttc_cents bigint, line_count integer, updated_at timestamp with time zone, sent_at timestamp with time zone, title text, client_name text, appointment_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select q.id, q.chantier_id, q.status, q.version, q.numero, q.total_ttc_cents,
    (select count(*)::int from public.quote_lines l where l.quote_id = q.id),
    q.updated_at, q.sent_at, c.title, coalesce(nullif(concat_ws(' ', cp.first_name, cp.last_name), ''), app.client_display_name(c.client_id)),
    (select a.starts_at from public.appointments a where a.chantier_id = c.id
     order by a.created_at desc limit 1)
  from public.quotes q
  join public.chantiers c on c.id = q.chantier_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  where q.artisan_id = app.my_owned_artisan_id()
  order by coalesce(q.sent_at, q.updated_at) desc
$function$;

create or replace function app.quote_live_document(p_quote_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'quote', jsonb_build_object(
      'id', q.id,
      'artisan_id', q.artisan_id,
      'status', q.status,
      'numero', q.numero,
      'version', q.version,
      -- Brouillon : date du jour, heure de Paris (remplacée par la date d'envoi).
      'issued_on', (now() at time zone 'Europe/Paris')::date,
      'total_ht_cents', q.total_ht_cents,
      'total_tva_cents', q.total_tva_cents,
      'total_ttc_cents', q.total_ttc_cents,
      'vat_breakdown', q.vat_breakdown
    )
    -- Remise du devis (lot 111), seulement quand il y en a une.
    || case when q.discount_ht_cents > 0 then jsonb_build_object(
         'discount_ht_cents', q.discount_ht_cents,
         'discount_percent_bp', q.discount_percent_bp) else '{}'::jsonb end,
    'lines', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'type', l.type,
        'designation', l.designation,
        'description', l.description,
        'quantity_milli', l.quantity_milli,
        'unit', l.unit,
        'unit_price_ht_cents', l.unit_price_ht_cents,
        'vat_rate_bp', l.vat_rate_bp,
        'total_ht_cents', l.total_ht_cents
      )
      -- Lot 111 : clés ajoutées seulement quand elles servent (les documents d'avant ne changent pas).
      || case when l.section is not null then jsonb_build_object('section', l.section) else '{}'::jsonb end
      || case when l.is_option then jsonb_build_object('is_option', true) else '{}'::jsonb end
      || case when l.unit_label is not null then jsonb_build_object('unit_label', l.unit_label) else '{}'::jsonb end
      order by l.position), '[]'::jsonb)
      from public.quote_lines l
      where l.quote_id = q.id
    ),
    'issuer', jsonb_build_object(
      'raison_sociale', a.raison_sociale,
      'nom_commercial', a.nom_commercial,
      'forme_juridique_code', a.forme_juridique_code,
      'siret', a.siret,
      'tva_intracom', a.tva_intracom,
      'assujetti_tva', a.assujetti_tva,
      'adresse_ligne', a.adresse_ligne,
      'code_postal', a.adresse_code_postal,
      'commune', a.adresse_commune,
      'email', u.email,
      'phone', ap.phone,
      -- Logo des documents (ADR 0038), figé avec l'émetteur à l'envoi du devis.
      'logo_path', a.logo_path,
      -- Activité non soumise à l'assurance décennale obligatoire : aucune mention (audit du 31/10).
      'decennale_non_soumis', a.decennale_non_soumis,
      -- Attestation décennale déposée (sauf refusée) ; son échéance est comparée à la date du devis.
      -- Renouvellement en attente (F-51) : l'attestation validée reste celle du devis.
      'decennale', (
        select jsonb_build_object(
          'assureur', d.assureur,
          'numero', d.numero,
          'couverture', d.couverture,
          'date_fin', d.date_fin
        )
        from public.artisan_documents d
        where d.artisan_id = a.id and d.type = 'decennale' and d.status <> 'refuse'
        order by d.status = 'valide' desc
        limit 1
      )
    ),
    'client', jsonb_build_object('first_name', coalesce(cp.first_name, cl.first_name),
      'last_name', coalesce(cp.last_name, cl.last_name))
      -- Client du carnet (lot 111 B) : entreprise, SIREN et adresse de facturation, si renseignés.
      || case when cl.id is not null then jsonb_strip_nulls(jsonb_build_object(
        'company', cl.company_name, 'siren', cl.siren, 'vat_number', cl.vat_number,
        'adresse', cl.adresse, 'code_postal', cl.code_postal, 'ville_nom', cl.ville_nom))
      else '{}'::jsonb end,
    'chantier', jsonb_build_object(
      'title', c.title,
      'adresse', c.adresse,
      'code_postal', c.code_postal,
      'ville_nom', c.ville_nom
    ),
    -- Modalités (validité, début, durée, échéancier) : fixées à l'envoi.
    'note', (select s.quote_note from public.artisan_pricing_settings s where s.artisan_id = q.artisan_id),
    -- Validité des réglages : « Validité : N jours à compter de l'envoi » dans l'aperçu.
    'validity_days', coalesce((select s.validity_days from public.artisan_pricing_settings s
      where s.artisan_id = q.artisan_id), 30),
    'terms', null
  )
  -- Note propre à ce devis (lot 111), en plus de la note de l'entreprise.
  || case when q.note is not null then jsonb_build_object('quote_note', q.note) else '{}'::jsonb end
  from public.quotes q
  join public.chantiers c on c.id = q.chantier_id
  join public.artisans a on a.id = q.artisan_id
  left join public.profiles ap on ap.user_id = a.user_id
  left join auth.users u on u.id = a.user_id
  left join public.profiles cp on cp.user_id = c.particulier_id
  left join public.clients cl on cl.id = c.client_id
  where q.id = p_quote_id
$function$;

create or replace function app.notify_chantier_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c public.chantiers;
  v_start bigint;
begin
  if new.event in ('rdv_fixe', 'devis_envoye')
     or (new.event = 'annulation' and new.details ->> 'par' = 'artisan') then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(c.particulier_id,
      case new.event
        when 'rdv_fixe' then 'rdv_fixe'::public.notification_type
        when 'devis_envoye' then 'devis_recu'::public.notification_type
        else 'chantier_annule'::public.notification_type
      end,
      jsonb_build_object(
        'chantier_id', c.id,
        'titre', c.title,
        'artisan', app.artisan_display_name(c.artisan_id),
        'rendez_vous', new.details ->> 'rendez_vous',
        'motif', new.details ->> 'motif',
        'quote_id', new.details ->> 'quote_id',
        'numero', new.details ->> 'numero',
        'montant_ttc', new.details -> 'montant_ttc'
      ));
    -- Client du carnet (lot 111 B) : e-mail avec le lien du devis.
    if new.event = 'devis_envoye' and c.client_id is not null then
      perform app.enqueue_client_quote_email((new.details ->> 'quote_id')::uuid, 'envoi');
    end if;
  elsif new.event in ('devis_refuse', 'revision_demandee', 'devis_signe') then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(a.user_id,
      case new.event
        when 'devis_refuse' then 'devis_refuse'::public.notification_type
        when 'devis_signe' then 'devis_signe'::public.notification_type
        else 'devis_modification'::public.notification_type
      end,
      jsonb_build_object(
        'chantier_id', c.id,
        'titre', c.title,
        'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
        'numero', new.details ->> 'numero',
        'motif', new.details ->> 'motif',
        'message', new.details ->> 'message',
        'montant_ttc', new.details -> 'montant_ttc',
        -- Seulement pour un devis sans acompte (les clés nulles ne sont pas gardées).
        'sans_acompte', case when (new.details ->> 'sans_acompte')::boolean then true end
      ))
    from public.artisans a
    left join public.profiles cp on cp.user_id = c.particulier_id
    where a.id = c.artisan_id;
    -- Client du carnet : le devis signé reste consultable par un nouveau lien.
    if new.event = 'devis_signe' and c.client_id is not null then
      perform app.enqueue_client_quote_email((new.details ->> 'quote_id')::uuid, 'signe');
    end if;
  elsif new.event = 'acompte_paye' then
    -- Sans acompte, la signature suffit : l'artisan est déjà prévenu par « devis signé ».
    if coalesce((new.details ->> 'sans_acompte')::boolean, false) then
      return new;
    end if;
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(a.user_id, 'acompte_paye'::public.notification_type, jsonb_build_object(
      'destinataire', 'artisan',
      'chantier_id', c.id,
      'titre', c.title,
      'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
      'montant', new.details -> 'montant'
    ))
    from public.artisans a
    left join public.profiles cp on cp.user_id = c.particulier_id
    where a.id = c.artisan_id;
    perform app.notify(c.particulier_id, 'acompte_paye'::public.notification_type, jsonb_build_object(
      'destinataire', 'client',
      'chantier_id', c.id,
      'titre', c.title,
      'artisan', app.artisan_display_name(c.artisan_id),
      'montant', new.details -> 'montant'
    ));
  elsif new.event = 'demarrage' then
    select * into c from public.chantiers where id = new.chantier_id;
    select (s ->> 'amount_cents')::bigint into v_start
    from public.quotes q, jsonb_array_elements(q.payment_schedule) s
    where q.chantier_id = c.id and q.status = 'signe' and s ->> 'trigger' = 'demarrage'
    order by q.version desc
    limit 1;
    if v_start > 0 then
      perform app.notify(c.particulier_id, 'demarrage_du'::public.notification_type, jsonb_build_object(
        'chantier_id', c.id,
        'titre', c.title,
        'artisan', app.artisan_display_name(c.artisan_id),
        'montant', v_start
      ));
    end if;
  elsif new.event in ('pv_sans_reserves', 'pv_avec_reserves') then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(a.user_id,
      case new.event
        when 'pv_sans_reserves' then 'pv_signe'::public.notification_type
        else 'reserves_emises'::public.notification_type
      end,
      jsonb_build_object(
        'chantier_id', c.id,
        'titre', c.title,
        'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
        'numero', new.details ->> 'numero',
        'reserves', new.details ->> 'reserves'
      ))
    from public.artisans a
    left join public.profiles cp on cp.user_id = c.particulier_id
    where a.id = c.artisan_id;
  elsif new.event = 'solde_paye' then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(a.user_id, 'solde_paye'::public.notification_type, jsonb_build_object(
      'destinataire', 'artisan',
      'chantier_id', c.id,
      'titre', c.title,
      'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
      'montant', new.details -> 'montant'
    ))
    from public.artisans a
    left join public.profiles cp on cp.user_id = c.particulier_id
    where a.id = c.artisan_id;
    perform app.notify(c.particulier_id, 'solde_paye'::public.notification_type, jsonb_build_object(
      'destinataire', 'client',
      'chantier_id', c.id,
      'titre', c.title,
      'artisan', app.artisan_display_name(c.artisan_id),
      'montant', new.details -> 'montant'
    ));
  elsif new.event = 'reserves_levees' then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(a.user_id, 'levee_confirmee'::public.notification_type, jsonb_build_object(
      'chantier_id', c.id,
      'titre', c.title,
      'client', coalesce(cp.first_name, app.client_display_name(c.client_id))
    ))
    from public.artisans a
    left join public.profiles cp on cp.user_id = c.particulier_id
    where a.id = c.artisan_id;
  elsif new.event in ('date_confirmee', 'fin_declaree') then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(c.particulier_id,
      case new.event
        when 'date_confirmee' then 'chantier_planifie'::public.notification_type
        else 'travaux_termines'::public.notification_type
      end,
      jsonb_build_object(
        'chantier_id', c.id,
        'titre', c.title,
        'artisan', app.artisan_display_name(c.artisan_id),
        'demarrage', new.details ->> 'demarrage',
        'photos', new.details -> 'photos'
      ));
  end if;
  return new;
end;
$function$;

/**
 * Relances du devis (ADR 0183), réglables par l'artisan (lot 111 B) : après N jours sans réponse
 * (0 : jamais) et 3 jours avant la fin de validité, avec son mot. Le client du carnet est relancé
 * par e-mail avec un nouveau lien ; le particulier MENAO, comme avant.
 */
create or replace function app.remind_quotes(p_now timestamp with time zone default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_today date := (p_now at time zone 'Europe/Paris')::date;
  v_count integer := 0;
  v_moment text;
begin
  for r in
    select q.id as quote_id, q.sent_at, q.valid_until, c.id as chantier_id, c.title,
      c.particulier_id, c.client_id, c.artisan_id, a.user_id as artisan_user,
      coalesce(nullif(concat_ws(' ', cp.first_name, cp.last_name), ''), app.client_display_name(c.client_id)) as client,
      coalesce(s.quote_reminder_days, 3) as days,
      coalesce(s.quote_reminder_before_end, true) as before_end,
      s.quote_reminder_message as message
    from public.quotes q
    join public.chantiers c on c.id = q.chantier_id
    join public.artisans a on a.id = c.artisan_id
    left join public.profiles cp on cp.user_id = c.particulier_id
    left join public.artisan_pricing_settings s on s.artisan_id = c.artisan_id
    where q.status = 'envoye' and q.sent_at is not null and q.valid_until is not null
      and c.status in ('devis_envoye', 'devis_en_revision')
      and not exists (
        select 1 from public.quotes newer
        where newer.chantier_id = q.chantier_id and newer.version > q.version
      )
  loop
    if r.valid_until >= v_today then
      v_moment := case
        when r.before_end and r.valid_until = v_today + 3 then 'expire_bientot'
        when r.days > 0 and r.sent_at <= p_now - make_interval(days => r.days)
          and r.valid_until > v_today + 3 then 'sans_reponse'
      end;
      if v_moment is not null and not exists (
        select 1 from public.notifications n
        where n.type in ('devis_relance', 'devis_client') and n.data ->> 'quote_id' = r.quote_id::text
          and n.data ->> 'moment' = v_moment
      ) then
        if r.client_id is not null then
          if app.enqueue_client_quote_email(r.quote_id, v_moment, r.message) then
            v_count := v_count + 1;
          end if;
        else
          perform app.notify(r.particulier_id, 'devis_relance', jsonb_build_object(
            'moment', v_moment, 'quote_id', r.quote_id, 'chantier_id', r.chantier_id,
            'titre', r.title, 'artisan', app.artisan_display_name(r.artisan_id),
            'date_fin', r.valid_until, 'message', r.message
          ));
          v_count := v_count + 1;
        end if;
      end if;
    elsif r.valid_until >= v_today - 7 and not exists (
      select 1 from public.notifications n
      where n.type = 'devis_expire' and n.data ->> 'quote_id' = r.quote_id::text
    ) then
      perform app.notify(r.artisan_user, 'devis_expire', jsonb_build_object(
        'quote_id', r.quote_id, 'chantier_id', r.chantier_id, 'titre', r.title,
        'client', r.client, 'date_fin', r.valid_until
      ));
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

create or replace function public.claim_notifications(p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, user_id uuid, type notification_type, data jsonb, email text, first_name text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with skipped as (
    update public.notifications n
    set status = 'ignoree', updated_at = now()
    where n.channel = 'email' and n.status = 'a_envoyer' and n.send_after <= now()
      and not app.email_wanted(n.user_id, n.type)
    returning n.id
  ),
  picked as (
    select n.id from public.notifications n
    where n.channel = 'email'
      and n.attempts < 5
      and ((n.status = 'a_envoyer' and n.send_after <= now())
           or (n.status = 'en_cours' and n.locked_at < now() - interval '10 minutes'))
      and app.email_wanted(n.user_id, n.type)
    order by n.created_at, n.id
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    for update skip locked
  ),
  claimed as (
    update public.notifications n
    set status = 'en_cours', attempts = n.attempts + 1, locked_at = now()
    from picked
    where n.id = picked.id
    returning n.id, n.user_id, n.ticket_id, n.candidate_id, n.client_id, n.type, n.data
  )
  select c.id, c.user_id, c.type, c.data,
    coalesce(u.email::text, t.contact_email, k.email, cl.email),
    coalesce(p.first_name, k.first_name, cl.first_name)
  from claimed c
  left join auth.users u on u.id = c.user_id
  left join public.tickets t on t.id = c.ticket_id
  left join public.commercial_candidates k on k.id = c.candidate_id
  left join public.profiles p on p.user_id = c.user_id
  left join public.clients cl on cl.id = c.client_id
$function$;

create or replace function public.complete_notification(p_id uuid, p_sent boolean, p_error text DEFAULT NULL::text, p_retry boolean DEFAULT true)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.notifications set
    status = case
      when p_sent then 'envoyee'::public.notification_status
      when p_retry and attempts < 5 then 'a_envoyer'::public.notification_status
      else 'echec'::public.notification_status
    end,
    sent_at = case when p_sent then now() end,
    last_error = case when p_sent then null else left(p_error, 200) end,
    locked_at = null,
    -- Le jeton du lien du client du carnet n'est gardé que le temps de l'envoi.
    data = case when client_id is not null and (p_sent or not p_retry or attempts >= 5)
      then data - 'lien' else data end
  where id = p_id and status = 'en_cours'
$function$;

create or replace function public.voice_quote_context(p_artisan_id uuid, p_chantier_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'chantier', c.title,
    'besoin', left(p.description, 1500),
    'metier', coalesce(t.label, ''),
    'commune', coalesce(c.ville_nom, p.ville_nom, ''),
    'assujetti_tva', coalesce(a.assujetti_tva, true),
    'prix_habituels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'designation', r.designation, 'unite', r.unit, 'prix_ht_centimes', r.unit_price_ht_cents,
        'tva_bp', r.vat_rate_bp
      ) order by r.updated_at desc)
      from (
        select d.* from (
          select distinct on (lower(l.designation)) l.designation, l.unit, l.unit_price_ht_cents,
            l.vat_rate_bp, l.updated_at
          from public.quote_lines l
          join public.quotes q on q.id = l.quote_id
          where q.artisan_id = a.id and l.unit_price_ht_cents > 0
          order by lower(l.designation), l.updated_at desc
        ) d
        order by d.updated_at desc
        limit 30
      ) r
    ), '[]'::jsonb),
    'droits', app.artisan_agents(a.id)
  )
  from public.chantiers c
  join public.artisans a on a.id = c.artisan_id
  left join public.projects p on p.id = c.project_id
  left join public.trades t on t.code = p.trade_code
  where c.id = p_chantier_id
    and c.artisan_id = p_artisan_id
    and c.status in ('rdv_planifie', 'devis_en_revision')
$function$;

-- Le niveau et les badges ne montent qu'avec les chantiers MENAO (décision du lot 111).
create or replace function app.gamification_metric(p_artisan uuid, p_metric text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (case p_metric
    when 'chantiers_clotures' then
      (select count(*) from public.chantiers c where c.artisan_id = p_artisan and c.status = 'cloture'
         and c.origin = 'menao')
    when 'sans_reserve' then
      (select count(*) from public.receptions r join public.chantiers c on c.id = r.chantier_id
       where c.artisan_id = p_artisan and c.origin = 'menao' and r.status = 'signe' and not r.with_reserves)
    when 'photos_total' then
      (select count(*) from public.chantier_updates u join public.chantiers c on c.id = u.chantier_id
       where c.artisan_id = p_artisan and c.origin = 'menao' and u.kind = 'photo')
    when 'photos_chantier_max' then
      (select coalesce(max(n), 0) from (
         select count(*) n from public.chantier_updates u join public.chantiers c on c.id = u.chantier_id
         where c.artisan_id = p_artisan and c.origin = 'menao' and u.kind = 'photo' group by u.chantier_id) x)
    -- Avis publiés : tranche du haut des curseurs (90 % ou plus, « Irréprochable », « À l'heure »…).
    when 'avis_excellents' then
      (select count(*) from public.reviews v where v.artisan_id = p_artisan and v.status = 'publie' and v.score >= 90)
    when 'avis_finitions' then
      (select count(*) from public.reviews v where v.artisan_id = p_artisan and v.status = 'publie' and v.quality >= 90)
    when 'avis_ponctualite' then
      (select count(*) from public.reviews v where v.artisan_id = p_artisan and v.status = 'publie' and v.delays >= 90)
    when 'avis_communication' then
      (select count(*) from public.reviews v where v.artisan_id = p_artisan and v.status = 'publie' and v.communication >= 90)
    when 'avis_proprete' then
      (select count(*) from public.reviews v where v.artisan_id = p_artisan and v.status = 'publie' and v.cleanliness >= 90)
    when 'reponses_avis' then
      (select count(*) from public.reviews v where v.artisan_id = p_artisan and v.reply is not null)
    -- Notes laissées par l'artisan sur ses clients (F-23).
    when 'avis_clients' then
      (select count(*) from public.client_ratings cr where cr.artisan_id = p_artisan)
    else 0
  end)::integer
$function$;

-- Classement : seuls les chantiers MENAO comptent dans « chantiers menés à terme ».
create or replace function app.artisan_charter_score(p_artisan uuid)
 RETURNS TABLE(notes numeric, delai72h numeric, reactivite numeric, planning numeric, chantiers_termines numeric, anciennete numeric, score smallint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with
  -- Notes des clients : moyenne des avis publiés (0 à 100), lissée.
  avis as (
    select case when s.review_count > 0
      then (s.global_score * s.review_count + 70 * 3)::numeric / (s.review_count + 3)
      else 70 end as v
    from (select 1) one
    left join public.artisan_scores s on s.artisan_id = p_artisan
  ),
  -- Règle des 72 h : demandes acceptées (devis envoyé sous 72 h ou non, une fois le délai passé)
  -- et demandes expirées sans réponse, sur 365 jours.
  devis as (
    select
      count(*) filter (where d.first_sent is not null and d.first_sent <= d.created_at + interval '72 hours') as ok,
      count(*) filter (where d.status = 'expiree'
        or d.first_sent is not null
        or now() > d.created_at + interval '72 hours') as n
    from (
      select r.status, r.created_at, (
        select min(q.sent_at) from public.quotes q
        join public.chantiers c on c.id = q.chantier_id
        where c.request_id = r.id and q.sent_at is not null
      ) as first_sent
      from public.requests r
      where r.artisan_id = p_artisan
        and r.status in ('acceptee', 'expiree')
        and r.created_at >= now() - interval '365 days'
    ) d
  ),
  -- Réactivité : demandes acceptées ou refusées sous 24 h (une demande expirée est un échec) et
  -- messages des clients suivis d'une réponse de l'artisan sous 24 h, sur 180 jours.
  reponses as (
    select
      count(*) filter (where r.responded_at is not null and r.responded_at <= r.created_at + interval '24 hours') as ok,
      count(*) as n
    from public.requests r
    where r.artisan_id = p_artisan
      and r.status in ('acceptee', 'refusee', 'expiree')
      and r.created_at >= now() - interval '180 days'
  ),
  messages as (
    select
      count(*) filter (where exists (
        select 1 from public.messages a
        where a.chantier_id = m.chantier_id and a.author_id = m.artisan_user
          and a.created_at > m.created_at and a.created_at <= m.created_at + interval '24 hours'
      )) as ok,
      count(*) as n
    from (
      -- Premier message d'une suite de messages du client (une seule réponse attendue).
      select x.chantier_id, x.created_at, x.artisan_user
      from (
        select mm.chantier_id, mm.created_at, mm.author_id, c.particulier_id, ar.user_id as artisan_user,
          lag(mm.author_id) over (partition by mm.chantier_id order by mm.created_at) as previous_author
        from public.messages mm
        join public.chantiers c on c.id = mm.chantier_id
        join public.artisans ar on ar.id = c.artisan_id
        where c.artisan_id = p_artisan and mm.created_at >= now() - interval '180 days'
      ) x
      where x.author_id = x.particulier_id
        and x.previous_author is distinct from x.particulier_id
        and x.created_at <= now() - interval '24 hours'
    ) m
  ),
  -- Chantiers menés à terme : réceptionnés ou clôturés, face aux annulations par l'artisan.
  chantiers as (
    select
      count(*) filter (where c.status in ('receptionne', 'cloture')) as ok,
      count(*) filter (where c.status in ('receptionne', 'cloture') or exists (
        select 1 from public.chantier_events e
        where e.chantier_id = c.id and e.event = 'annulation' and e.details ->> 'par' = 'artisan'
      )) as n
    from public.chantiers c
    where c.artisan_id = p_artisan and c.origin = 'menao' and c.created_at >= now() - interval '365 days'
  ),
  -- Ancienneté depuis la validation du dossier (24 mois pour le maximum) et badges obtenus.
  anciennete as (
    select
      least(1, greatest(0, extract(epoch from now() - coalesce(
        (select min(v.created_at) from public.artisan_reviews v where v.artisan_id = p_artisan and v.decision = 'valide'),
        now())) / 86400 / 30.44 / 24)) as seniority,
      case when (select count(*) from public.badges b where b.active) > 0
        then least(1, (select count(*) from public.artisan_badges ab where ab.artisan_id = p_artisan)::numeric
          / (select count(*) from public.badges b where b.active))
        else 0 end as badges
  ),
  planning as (
    select case
      when a.planning_updated_at is null then 0
      when now() - a.planning_updated_at <= interval '7 days' then 100
      else greatest(0, least(1, (28 - extract(epoch from now() - a.planning_updated_at) / 86400) / 21)) * 100
    end as v
    from public.artisans a where a.id = p_artisan
  ),
  parts as (
    select
      (select v from avis) as notes,
      app.ranking_rate((select ok from devis), (select n from devis)) as delai72h,
      app.ranking_rate((select ok from reponses) + (select ok from messages),
                       (select n from reponses) + (select n from messages)) as reactivite,
      coalesce((select v from planning), 0) as planning,
      app.ranking_rate((select ok from chantiers), (select n from chantiers)) as chantiers_termines,
      ((select seniority from anciennete) * 0.5 + (select badges from anciennete) * 0.5) * 100 as anciennete
  )
  select
    round(p.notes, 1), round(p.delai72h, 1), round(p.reactivite, 1), round(p.planning, 1),
    round(p.chantiers_termines, 1), round(p.anciennete, 1),
    round((40 * p.notes + 20 * p.delai72h + 15 * p.reactivite + 10 * p.planning
           + 10 * p.chantiers_termines + 5 * p.anciennete) / 100)::smallint
  from parts p
$function$;

-- ---------------------------------------------------------------------------------------------
-- Demande de modification : même règle pour le client MENAO et le client du lien.
-- ---------------------------------------------------------------------------------------------

/**
 * Demande de modification d'un devis envoyé (F-21) : le devis passe en « modification demandée »
 * et une nouvelle version reprend ses lignes, sa remise, sa note et les coûts privés de l'artisan.
 * Le droit sur le devis est vérifié par l'appelant.
 */
create function app.request_quote_revision(p_quote_id uuid, p_message text, p_par text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.quotes;
  v_message text := btrim(coalesce(p_message, ''));
  v_draft uuid;
begin
  select * into q from public.quotes where id = p_quote_id for update;
  if q.status <> 'envoye'
     or (select status from public.chantiers where id = q.chantier_id) <> 'devis_envoye' then
    raise exception 'Ce devis n''attend plus de réponse' using errcode = '22023';
  end if;
  if char_length(v_message) not between 10 and 1000 then
    raise exception 'Décrivez la modification souhaitée (10 à 1 000 caractères)' using errcode = '22023';
  end if;
  if q.version >= 99 then
    raise exception 'Nombre maximal de versions atteint' using errcode = '22023';
  end if;

  update public.quotes set status = 'revision_demandee', responded_at = now(), client_message = v_message
  where id = q.id;
  insert into public.quotes (chantier_id, artisan_id, version, supersedes_id)
  values (q.chantier_id, q.artisan_id, q.version + 1, q.id)
  returning id into v_draft;
  insert into public.quote_lines (quote_id, position, type, designation, description, quantity_milli,
    unit, unit_price_ht_cents, vat_rate_bp, total_ht_cents, section, is_option, unit_label)
  select v_draft, l.position, l.type, l.designation, l.description, l.quantity_milli, l.unit,
    l.unit_price_ht_cents, l.vat_rate_bp, l.total_ht_cents, l.section, l.is_option, l.unit_label
  from public.quote_lines l
  where l.quote_id = q.id;
  -- Remise et note du devis (lot 111) : reprises avec les lignes.
  update public.quotes set discount_percent_bp = q.discount_percent_bp,
    discount_amount_cents = q.discount_amount_cents, note = q.note
  where id = v_draft;
  -- Coûts privés de l'artisan : repris aussi.
  insert into public.quote_line_costs (quote_id, position, unit_cost_cents, work_id, origin)
  select v_draft, c.position, c.unit_cost_cents, c.work_id, c.origin
  from public.quote_line_costs c
  where c.quote_id = q.id;
  perform app.refresh_quote_totals(v_draft);

  perform public.transition_chantier(q.chantier_id, 'revision_demandee',
    jsonb_build_object('quote_id', q.id, 'numero', q.numero, 'message', v_message)
    || case when p_par is null then '{}'::jsonb else jsonb_build_object('par', p_par) end);
  return v_draft;
end;
$$;
revoke execute on function app.request_quote_revision(uuid, text, text) from public, anon, authenticated;

create or replace function public.particulier_request_quote_revision(p_quote_id uuid, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.quotes q join public.chantiers c on c.id = q.chantier_id
    where q.id = p_quote_id and c.particulier_id = auth.uid()
  ) then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  return app.request_quote_revision(p_quote_id, p_message, null);
end;
$$;

/** Le client du lien demande une modification (même règle que dans l'espace MENAO). */
create function public.client_request_quote_revision(p_token text, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.quote_links;
begin
  l := app.quote_link_of(p_token);
  if l.id is null then
    raise exception 'Lien introuvable ou expiré' using errcode = '42501';
  end if;
  return app.request_quote_revision(l.quote_id, p_message, 'lien');
end;
$$;
revoke execute on function public.client_request_quote_revision(text, text) from public;
grant execute on function public.client_request_quote_revision(text, text) to anon, authenticated;
