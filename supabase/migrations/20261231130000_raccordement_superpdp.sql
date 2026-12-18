-- Raccordement à la plateforme agréée SUPER PDP (lot 120, lot B, F-313, ADR 0504). Le patron
-- relie son entreprise une fois : il passe chez SUPER PDP (compte, vérification d'identité et de
-- l'entreprise, adresse de réception à son SIREN), puis autorise MENAO (OAuth 2.1). MENAO relève
-- ensuite ses factures reçues toutes les 15 minutes (Edge Function einvoice-sync) et renvoie les
-- statuts « Prise en charge » et « Refusée » (status_to_send, lot C).
--
-- Les clés d'accès sont chiffrées par les fonctions serveur et gardées dans une table que seule la
-- clé de service lit. Le site et l'appli ne voient que l'état du raccordement.
--
-- Interrupteur : `factures_electroniques_actives` (lot C), fermé tant que le contrat n'est pas
-- signé. La plateforme (bac à sable ou production) se règle côté serveur (SUPERPDP_ENV).

-- ---------------------------------------------------------------------------------------------
-- Raccordement de l'entreprise (un par entreprise)
-- ---------------------------------------------------------------------------------------------
create table public.einvoice_connections (
  artisan_id uuid primary key references public.artisans (id) on delete cascade,
  platform text not null default 'superpdp' check (platform = 'superpdp'),
  env text not null check (env in ('sandbox', 'production')),
  status text not null check (
    status in ('en_cours', 'transfert', 'reliee', 'ailleurs', 'refusee', 'a_reconnecter', 'deliee')
  ),
  -- Entreprise chez SUPER PDP (numéro et raison sociale, pas de donnée personnelle).
  company_id bigint,
  company_number text check (company_number ~ '^[0-9]{9}$'),
  company_name text check (char_length(company_name) between 1 and 200),
  -- Adresse de réception active (SIREN, ou 0225:… au bac à sable).
  directory_identifier text check (char_length(directory_identifier) between 1 and 80),
  -- L'artisan garde son autre plateforme (« Garder l'autre ») : plus de bandeau.
  keep_elsewhere boolean not null default false,
  -- Dernière facture relevée (identifiant SUPER PDP, strictement croissant par entreprise).
  last_invoice_id bigint not null default 0 check (last_invoice_id >= 0),
  last_sync_at timestamptz,
  -- Code court de la dernière erreur (jeton, plateforme, reseau…), jamais de donnée personnelle.
  last_error text check (char_length(last_error) between 1 and 40),
  last_error_at timestamptz,
  connected_by uuid references auth.users (id) on delete set null,
  connected_at timestamptz not null default now(),
  disconnected_at timestamptz,
  updated_at timestamptz not null default now()
);
create index einvoice_connections_sync_idx on public.einvoice_connections (last_sync_at nulls first)
  where status in ('en_cours', 'transfert', 'reliee', 'ailleurs');

alter table public.einvoice_connections enable row level security;
revoke all on public.einvoice_connections from anon, authenticated;
grant select on public.einvoice_connections to authenticated;
create policy "einvoice_connections : lecture par le patron et l'équipe MENAO"
  on public.einvoice_connections for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) or (select app.is_staff()));

-- Clés d'accès chiffrées : clé de service seulement (aucune politique, aucun droit).
create table public.einvoice_connection_tokens (
  artisan_id uuid primary key references public.einvoice_connections (artisan_id) on delete cascade,
  refresh_token_enc text not null check (char_length(refresh_token_enc) between 20 and 4000),
  access_token_enc text check (char_length(access_token_enc) between 20 and 8000),
  access_expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.einvoice_connection_tokens enable row level security;
revoke all on public.einvoice_connection_tokens from public, anon, authenticated;

-- Demandes d'autorisation en cours (état OAuth, vérificateur PKCE chiffré), 30 minutes.
create table public.einvoice_oauth_states (
  state_hash text primary key check (state_hash ~ '^[0-9a-f]{64}$'),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  code_verifier_enc text not null check (char_length(code_verifier_enc) between 20 and 1000),
  return_origin text not null check (char_length(return_origin) between 8 and 200),
  from_app boolean not null default false,
  created_at timestamptz not null default now()
);
create index einvoice_oauth_states_created_idx on public.einvoice_oauth_states (created_at);
alter table public.einvoice_oauth_states enable row level security;
revoke all on public.einvoice_oauth_states from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Statuts renvoyés au fournisseur : essais et dernière erreur (refus de la plateforme).
-- ---------------------------------------------------------------------------------------------
alter table public.received_einvoices
  add column status_attempts smallint not null default 0 check (status_attempts between 0 and 100),
  add column status_error text check (char_length(status_error) between 1 and 40);

-- ---------------------------------------------------------------------------------------------
-- Ce que voit le patron dans Mon entreprise : interrupteur, état du raccordement, factures
-- reçues ce mois-ci. Rien pour l'équipe de l'entreprise (null).
-- ---------------------------------------------------------------------------------------------
create function public.my_einvoice_connection()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_c public.einvoice_connections;
  v_month integer;
begin
  if v_artisan is null then
    return null;
  end if;
  select * into v_c from public.einvoice_connections c where c.artisan_id = v_artisan;
  select count(*) into v_month from public.received_einvoices r
  where r.artisan_id = v_artisan and r.platform = 'superpdp'
    and r.created_at >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
  return jsonb_build_object(
    'open', app.setting_enabled('factures_electroniques_actives'),
    'status', case when v_c.artisan_id is null then null else v_c.status end,
    'env', v_c.env,
    'company_name', v_c.company_name,
    'directory_identifier', v_c.directory_identifier,
    'keep_elsewhere', coalesce(v_c.keep_elsewhere, false),
    'last_sync_at', v_c.last_sync_at,
    'connected_at', v_c.connected_at,
    'received_this_month', v_month
  );
end;
$$;
revoke execute on function public.my_einvoice_connection() from public, anon;
grant execute on function public.my_einvoice_connection() to authenticated;

-- « Garder l'autre » (ou revenir dessus) : le patron seul.
create function public.artisan_keep_einvoice_elsewhere(p_keep boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
begin
  if v_artisan is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  update public.einvoice_connections
  set keep_elsewhere = coalesce(p_keep, false), updated_at = now()
  where artisan_id = v_artisan;
  return found;
end;
$$;
revoke execute on function public.artisan_keep_einvoice_elsewhere(boolean) from public, anon;
grant execute on function public.artisan_keep_einvoice_elsewhere(boolean) to authenticated;

-- Admin : entreprises reliées, dernière relève, erreurs, statuts en attente (équipe MENAO).
create function public.admin_einvoice_connections()
returns table (
  artisan_id uuid,
  raison_sociale text,
  env text,
  status text,
  last_sync_at timestamptz,
  last_error text,
  last_error_at timestamptz,
  received_count bigint,
  statuses_pending bigint,
  statuses_failed bigint,
  connected_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_staff() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  return query
  select c.artisan_id, a.raison_sociale, c.env, c.status, c.last_sync_at, c.last_error,
    c.last_error_at,
    (select count(*) from public.received_einvoices r
     where r.artisan_id = c.artisan_id and r.platform = 'superpdp'),
    (select count(*) from public.received_einvoices r
     where r.artisan_id = c.artisan_id and r.platform = 'superpdp' and r.status_to_send is not null),
    (select count(*) from public.received_einvoices r
     where r.artisan_id = c.artisan_id and r.platform = 'superpdp' and r.status_error is not null),
    c.connected_at
  from public.einvoice_connections c
  join public.artisans a on a.id = c.artisan_id
  order by c.last_error_at desc nulls last, c.connected_at desc;
end;
$$;
revoke execute on function public.admin_einvoice_connections() from public, anon;
grant execute on function public.admin_einvoice_connections() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Relève toutes les 15 minutes (Edge Function einvoice-sync, secret partagé), seulement si
-- l'interrupteur est ouvert et qu'une entreprise est reliée. Ménage des demandes d'autorisation.
-- ---------------------------------------------------------------------------------------------
create function app.dispatch_einvoice_sync()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  delete from public.einvoice_oauth_states where created_at < now() - interval '1 hour';
  if not app.setting_enabled('factures_electroniques_actives') or not exists (
    select 1 from public.einvoice_connections c
    where c.status in ('en_cours', 'transfert', 'reliee', 'ailleurs')
  ) then
    return false;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'menao_notify_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'menao_notify_secret';
  if v_url is null or v_secret is null or v_url !~ '/notify/?$' then
    return false;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/notify/?$', '/einvoice-sync'),
    body := '{"batch":true}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-menao-secret', v_secret),
    timeout_milliseconds := 140000
  );
  return true;
end;
$$;
revoke execute on function app.dispatch_einvoice_sync() from public, anon, authenticated;
select cron.schedule('menao-factures-electroniques', '*/15 * * * *', 'select app.dispatch_einvoice_sync()');
