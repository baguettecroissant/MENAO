-- Factures reçues par e-mail (lot 115 C « Zéro saisie », F-304, ADR 0497). Chaque entreprise a une
-- adresse sur le domaine de réception (`<slug du nom>.<suffixe aléatoire>@factures.menao.fr`,
-- reçue par Resend). Les pièces jointes d'un message (PDF, JPEG, PNG) arrivent dans « À vérifier »
-- (expense_pieces, source « email »), lues par l'IA, et ne comptent nulle part avant la validation
-- du patron (ADR 0495).
--
-- L'expéditeur n'est PAS authentifié : l'adresse est le secret (suffixe de 8 caractères non
-- devinable), et rien n'entre dans les comptes sans le patron. Ni l'expéditeur, ni l'objet, ni le
-- texte du message ne sont gardés : seuls les identifiants techniques de Resend (message, pièce
-- jointe) le sont, pour ne jamais créer deux fois la même pièce.
--
-- Droits (ADR 0466) : le patron seul lit son adresse. Écritures par les fonctions ci-dessous
-- (Edge Function expense-email, clé de service).
--
-- TODO(legal) : durée de conservation des pièces reçues par e-mail et de leur registre
-- (expense_email_receipts) ; données de tiers contenues dans les pièces transférées (factures
-- d'un fournisseur, coordonnées) ; information à donner à l'artisan sur cette adresse.

-- Interrupteur : fermé tant que le domaine de réception n'est pas en service (DNS, webhook).
-- Fermé, aucune adresse n'est créée ni montrée, et un message reçu est ignoré.
insert into public.platform_settings (key, value) values ('factures_email_actives', 'false')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------
-- Adresse de réception : une par entreprise. Partie locale toujours en minuscules (la recherche
-- met le destinataire en minuscules : l'adresse est insensible à la casse).
-- ---------------------------------------------------------------------------------------------
create table public.expense_inbound_addresses (
  artisan_id uuid primary key references public.artisans (id) on delete cascade,
  local_part text not null unique check (
    char_length(local_part) <= 64
    and local_part ~ '^[a-z0-9]+(-[a-z0-9]+)*\.[abcdefghjkmnpqrstuvwxyz23456789]{8}$'
  ),
  created_at timestamptz not null default now()
);

alter table public.expense_inbound_addresses enable row level security;
revoke all on public.expense_inbound_addresses from anon, authenticated;
grant select on public.expense_inbound_addresses to authenticated;
-- Le patron seul : ni chef, ni ouvrier, ni équipe MENAO, ni autre entreprise.
create policy "expense_inbound_addresses : lecture par le patron"
  on public.expense_inbound_addresses for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));

-- Registre des pièces jointes déjà reçues : une pièce = un message Resend + une pièce jointe.
-- Gardé après la validation ou la mise à l'écart de la pièce, pour qu'un événement rejoué ne la
-- recrée pas. Aucune donnée du message.
create table public.expense_email_receipts (
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  email_id text not null check (char_length(email_id) between 1 and 100),
  attachment_id text not null check (char_length(attachment_id) between 1 and 100),
  created_at timestamptz not null default now(),
  primary key (artisan_id, email_id, attachment_id)
);
alter table public.expense_email_receipts enable row level security;
-- Aucune politique : table technique, lue et écrite par les fonctions seulement.
revoke all on public.expense_email_receipts from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Partie lisible de l'adresse, tirée du nom de l'entreprise : sans accents, en minuscules, lettres
-- et chiffres séparés par des tirets, 24 caractères au plus ; « factures » si rien n'est lisible.
-- Mêmes règles que expenseInboundSlug (@menao/core).
-- ---------------------------------------------------------------------------------------------
create function app.expense_inbound_slug(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(pg_catalog.rtrim(pg_catalog.left(pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.lower(pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(
        pg_catalog.regexp_replace(normalize(coalesce(p_name, ''), NFD), '[\u0300-\u036f]', '', 'g'),
        'œ', 'oe'), 'Œ', 'oe'), 'æ', 'ae'), 'Æ', 'ae')),
      '[^a-z0-9]+', '-', 'g'),
    '-'), 24), '-'), ''), 'factures')
$$;
revoke execute on function app.expense_inbound_slug(text) from public, anon, authenticated;

-- Suffixe non devinable : 8 caractères d'un alphabet de 31 signes sans i, l, o, 0 ni 1, tirés
-- sans biais (un octet au-delà de 247 est rejeté).
create function app.expense_inbound_suffix()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_suffix text := '';
  v_byte integer;
begin
  while char_length(v_suffix) < 8 loop
    v_byte := get_byte(extensions.gen_random_bytes(1), 0);
    if v_byte < 248 then
      v_suffix := v_suffix || substr(v_alphabet, (v_byte % 31) + 1, 1);
    end if;
  end loop;
  return v_suffix;
end;
$$;
revoke execute on function app.expense_inbound_suffix() from public, anon, authenticated;

-- Nouvelle adresse de l'entreprise ; `p_replace` : remplace celle qui existe (adresse divulguée),
-- l'ancienne cesse aussitôt de recevoir. Renvoie la partie locale en vigueur.
create function app.set_expense_inbound_address(p_artisan_id uuid, p_replace boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_local text;
begin
  select app.expense_inbound_slug(coalesce(nullif(btrim(a.nom_commercial), ''), a.raison_sociale))
  into v_slug
  from public.artisans a where a.id = p_artisan_id;
  if not found then
    return null;
  end if;
  if p_replace then
    delete from public.expense_inbound_addresses where artisan_id = p_artisan_id;
  end if;
  for v_try in 1..5 loop
    begin
      insert into public.expense_inbound_addresses (artisan_id, local_part)
      values (p_artisan_id, v_slug || '.' || app.expense_inbound_suffix())
      on conflict (artisan_id) do nothing;
      exit;
    exception when unique_violation then
      -- Même partie locale qu'une autre entreprise : nouveau tirage.
      null;
    end;
  end loop;
  select e.local_part into v_local
  from public.expense_inbound_addresses e where e.artisan_id = p_artisan_id;
  return v_local;
end;
$$;
revoke execute on function app.set_expense_inbound_address(uuid, boolean)
  from public, anon, authenticated;

-- Entreprise du patron connecté, si la réception est en service et son espace pro ouvert.
create function app.my_expense_inbound_artisan()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
  from public.artisans a
  where a.id = app.my_owned_artisan_id()
    and a.status in ('valide', 'suspendu', 'radie')
    and app.setting_enabled('factures_email_actives')
$$;
revoke execute on function app.my_expense_inbound_artisan() from public, anon, authenticated;

-- Adresse de réception du patron connecté (partie locale), créée à la première demande. Null si
-- la réception n'est pas en service, ou pour tout autre compte que le patron.
create function public.artisan_expense_inbound_address()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_expense_inbound_artisan();
begin
  if v_artisan is null then
    return null;
  end if;
  return app.set_expense_inbound_address(v_artisan, false);
end;
$$;
revoke execute on function public.artisan_expense_inbound_address() from public, anon;
grant execute on function public.artisan_expense_inbound_address() to authenticated;

-- Nouvelle adresse (l'ancienne a été divulguée) : le patron seul.
create function public.artisan_rotate_expense_inbound_address()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_expense_inbound_artisan();
begin
  if v_artisan is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  return app.set_expense_inbound_address(v_artisan, true);
end;
$$;
revoke execute on function public.artisan_rotate_expense_inbound_address() from public, anon;
grant execute on function public.artisan_rotate_expense_inbound_address() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Edge Function expense-email : à quelle entreprise va ce destinataire ? Rien si l'adresse est
-- inconnue, si la réception n'est pas en service ou si l'espace pro de l'entreprise est fermé.
-- ---------------------------------------------------------------------------------------------
create function public.expense_inbound_target(p_local_part text)
returns table (artisan_id uuid, owner_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.user_id
  from public.expense_inbound_addresses e
  join public.artisans a on a.id = e.artisan_id and a.status in ('valide', 'suspendu', 'radie')
  where e.local_part = pg_catalog.lower(btrim(p_local_part))
    and app.setting_enabled('factures_email_actives')
$$;
revoke execute on function public.expense_inbound_target(text) from public, anon, authenticated;
grant execute on function public.expense_inbound_target(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Nouvelle pièce reçue par e-mail, une fois le fichier vérifié et rangé. Elle arrive non lue ; la
-- lecture est posée ensuite (ci-dessous), pour qu'un traitement interrompu ne perde aucune pièce.
-- Renvoie null si cette pièce jointe de ce message a déjà été reçue (événement rejoué) :
-- l'appelant retire alors le fichier qu'il vient de ranger.
-- ---------------------------------------------------------------------------------------------
create function public.add_expense_email_piece(
  p_artisan_id uuid,
  p_email_id text,
  p_attachment_id text,
  p_document_path text,
  p_document_mime text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (
    select 1 from public.artisans a
    where a.id = p_artisan_id and a.status in ('valide', 'suspendu', 'radie')
  ) then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if p_document_path is null
    or pg_catalog.left(p_document_path, 48) <> p_artisan_id::text || '/a-verifier/'
    or p_document_mime is null
    or p_document_mime not in ('application/pdf', 'image/jpeg', 'image/png')
    or nullif(btrim(p_email_id), '') is null
    or nullif(btrim(p_attachment_id), '') is null then
    raise exception 'piece_invalide' using errcode = '22023';
  end if;
  -- Garde-fou (ADR 0495) : une boîte qui déborde n'accepte plus rien tant qu'elle n'est pas traitée.
  if (select count(*) from public.expense_pieces e where e.artisan_id = p_artisan_id) >= 300 then
    raise exception 'boite_pleine' using errcode = '54000';
  end if;

  insert into public.expense_email_receipts (artisan_id, email_id, attachment_id)
  values (p_artisan_id, btrim(p_email_id), btrim(p_attachment_id))
  on conflict do nothing;
  if not found then
    return null;
  end if;

  insert into public.expense_pieces (artisan_id, source, document_path, document_mime)
  values (p_artisan_id, 'email', p_document_path, p_document_mime)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.add_expense_email_piece(uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.add_expense_email_piece(uuid, text, text, text, text)
  to service_role;

-- Lecture d'une pièce reçue par e-mail : colonnes posées par expensePieceColumns (@menao/core),
-- comme add_expense_piece. Seulement sur une pièce « email » encore non lue (le patron a pu la
-- valider ou l'écarter entre-temps : rien ne se passe alors).
create function public.set_expense_email_piece_reading(p_piece_id uuid, p_reading jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r jsonb := coalesce(p_reading, '{}'::jsonb);
begin
  update public.expense_pieces
  set
    chantier_hint = case when jsonb_typeof(v_r -> 'chantier_hint') = 'object' then v_r -> 'chantier_hint' end,
    is_read = coalesce((v_r ->> 'is_read')::boolean, false),
    title = nullif(pg_catalog.left(btrim(v_r ->> 'title'), 140), ''),
    supplier_name = nullif(pg_catalog.left(btrim(v_r ->> 'supplier_name'), 120), ''),
    reference = nullif(pg_catalog.left(btrim(v_r ->> 'reference'), 60), ''),
    kind = nullif(v_r ->> 'kind', '')::public.expense_kind,
    category = nullif(v_r ->> 'category', '')::public.expense_category,
    issued_on = nullif(v_r ->> 'issued_on', '')::date,
    due_on = nullif(v_r ->> 'due_on', '')::date,
    paid = coalesce((v_r ->> 'paid')::boolean, false),
    total_ht_cents = (v_r ->> 'total_ht_cents')::bigint,
    total_tva_cents = (v_r ->> 'total_tva_cents')::bigint,
    lines = case when jsonb_typeof(v_r -> 'lines') = 'array' then v_r -> 'lines' else '[]'::jsonb end
  where id = p_piece_id and source = 'email' and not is_read;
  return found;
end;
$$;
revoke execute on function public.set_expense_email_piece_reading(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.set_expense_email_piece_reading(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Le patron est prévenu une seule fois par message reçu : « n factures reçues par e-mail », avec
-- les fournisseurs lus. Application et push, jamais d'e-mail. Pour lui seul.
-- ---------------------------------------------------------------------------------------------
create function public.notify_expense_email(
  p_artisan_id uuid,
  p_email_id text,
  p_count integer,
  p_suppliers text[]
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_suppliers jsonb;
begin
  select a.user_id into v_owner from public.artisans a where a.id = p_artisan_id;
  if v_owner is null or coalesce(p_count, 0) < 1 or nullif(btrim(p_email_id), '') is null then
    return false;
  end if;
  if exists (
    select 1 from public.notifications n
    where n.user_id = v_owner
      and n.type = 'factures_email_recues'::public.notification_type
      and n.data ->> 'email_id' = btrim(p_email_id)
  ) then
    return false;
  end if;
  select coalesce(jsonb_agg(s.name order by s.rang), '[]'::jsonb) into v_suppliers
  from (
    select pg_catalog.left(btrim(u.name), 120) as name, min(u.rang) as rang
    from unnest(coalesce(p_suppliers, '{}'::text[])) with ordinality as u (name, rang)
    where nullif(btrim(u.name), '') is not null
    group by 1
    order by 2
    limit 20
  ) s;
  perform app.notify(v_owner, 'factures_email_recues'::public.notification_type, jsonb_build_object(
    'email_id', btrim(p_email_id),
    'nombre', least(p_count, 20),
    'fournisseurs', v_suppliers
  ));
  return true;
end;
$$;
revoke execute on function public.notify_expense_email(uuid, text, integer, text[])
  from public, anon, authenticated;
grant execute on function public.notify_expense_email(uuid, text, integer, text[]) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Pièces refusées (plus de 20 dans le message, plus de 10 Mo, ni PDF ni image, boîte pleine, trop
-- de messages en une heure) : l'explication part au PATRON, jamais à l'expéditeur (l'adresse ne
-- doit pas servir de relais de courrier indésirable). Application, push et e-mail ; une fois par
-- message, trois par heure et par entreprise au plus.
-- `p_reasons` : { "trop_nombreuses": n, "trop_lourdes": n, "type_refuse": n, "boite_pleine": n,
-- "trop_de_messages": true }.
-- ---------------------------------------------------------------------------------------------
create function public.notify_expense_email_refusal(
  p_artisan_id uuid,
  p_email_id text,
  p_reasons jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_r jsonb := coalesce(p_reasons, '{}'::jsonb);
  v_data jsonb := '{}'::jsonb;
  v_key text;
  v_count integer;
begin
  select a.user_id into v_owner from public.artisans a where a.id = p_artisan_id;
  if v_owner is null or nullif(btrim(p_email_id), '') is null then
    return false;
  end if;
  foreach v_key in array array['trop_nombreuses', 'trop_lourdes', 'type_refuse', 'boite_pleine'] loop
    if jsonb_typeof(v_r -> v_key) = 'number' then
      v_count := least(greatest((v_r ->> v_key)::numeric, 0), 100)::integer;
      if v_count > 0 then
        v_data := v_data || jsonb_build_object(v_key, v_count);
      end if;
    end if;
  end loop;
  if v_r -> 'trop_de_messages' = 'true'::jsonb then
    v_data := v_data || jsonb_build_object('trop_de_messages', true);
  end if;
  if v_data = '{}'::jsonb then
    return false;
  end if;
  if exists (
    select 1 from public.notifications n
    where n.user_id = v_owner
      and n.type = 'factures_email_refusees'::public.notification_type
      and n.data ->> 'email_id' = btrim(p_email_id)
  ) then
    return false;
  end if;
  if not public.consume_rate_limit('expense-email-refus:artisan:' || p_artisan_id::text, 3, 3600) then
    return false;
  end if;
  perform app.notify(v_owner, 'factures_email_refusees'::public.notification_type,
    v_data || jsonb_build_object('email_id', btrim(p_email_id)));
  return true;
end;
$$;
revoke execute on function public.notify_expense_email_refusal(uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.notify_expense_email_refusal(uuid, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- « Factures reçues par e-mail » : notification dans l'application et en push, jamais par e-mail
-- (comme le ticket envoyé). Fonction complétée en place (texte attendu vérifié, sinon la migration
-- échoue). « Pièces refusées » garde son e-mail : c'est l'explication promise.
-- ---------------------------------------------------------------------------------------------
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef(
    'app.email_wanted(uuid, public.notification_type)'::regprocedure);
  v_old constant text := $a$('badge_debloque', 'niveau_atteint', 'ticket_envoye')$a$;
  v_new constant text := $b$('badge_debloque', 'niveau_atteint', 'ticket_envoye', 'factures_email_recues')$b$;
begin
  if pg_catalog.strpos(v_def, v_old) = 0 then
    raise exception 'app.email_wanted : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_old, v_new);
end;
$do$;
