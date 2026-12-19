-- Facture électronique, lot F (lot 123, F-319, ADR 0507) : les factures de MENAO lui-même.
-- Menao France facture des entreprises (les artisans) : ses factures d'abonnement, de recharge de
-- minutes et ses avoirs, émis par Stripe, partent aussi en facture électronique, par son propre
-- compte SUPER PDP ; les factures de ses fournisseurs français arrivent dans l'admin.
--
--  - Stripe reste l'émetteur (numéro, TVA, PDF) : le webhook garde une image figée de chaque
--    facture finalisée et de chaque avoir, une fois l'interrupteur ouvert ;
--  - la relève (einvoice-sync, toutes les 15 min) la transforme en Factur-X et la dépose vers
--    l'adresse de l'artisan dans l'annuaire ; « Encaissée » (fr:212) part une fois payée ;
--  - les factures reçues sont prises en charge toutes seules ; l'équipe peut les refuser ;
--  - un artisan relié par MENAO (lot B) retrouve la facture de MENAO dans ses dépenses, déjà
--    validée, catégorie « Logiciel et abonnements ».
--
-- Droits : l'équipe MENAO lit (admin et support), l'admin seul refuse ou renvoie ; l'entreprise
-- facturée lit ses propres factures (patron et gestionnaires) ; écritures par la clé de service
-- (webhook Stripe, relève). Interrupteur fermé.
--
-- TODO(legal) : TVA de Menao France sur les débits ou à l'encaissement (« Encaissée » envoyé ou
-- non) ; autofacturation des commissions et primes (aucune ici) ; acquisitions auprès de
-- fournisseurs étrangers (hors de ce lot) ; obligation de réception des artisans sans plateforme
-- (questions pour l'expert-comptable).

insert into public.platform_settings (key, value) values
  ('factures_menao_actives', 'false'),
  -- Identité de Menao France sur ses factures (le SIREN, lui, vient du compte SUPER PDP).
  ('factures_menao_vendeur', jsonb_build_object(
    'raison_sociale', 'Menao France',
    'adresse_ligne', '470 promenade des Anglais',
    'code_postal', '06200',
    'commune', 'Nice'))
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------
-- 1. Le compte SUPER PDP de Menao France (une seule ligne, tenue par la relève)
-- ---------------------------------------------------------------------------------------------
create table public.menao_einvoice_account (
  id boolean primary key default true check (id),
  company_id bigint,
  company_number text check (company_number ~ '^[0-9]{9}$'),
  company_name text check (char_length(company_name) between 1 and 200),
  directory_identifier text check (char_length(directory_identifier) between 1 and 80),
  -- Dernier événement de statut lu, dernière facture reçue relevée (identifiants croissants).
  event_cursor bigint not null default 0 check (event_cursor >= 0),
  invoice_cursor bigint not null default 0 check (invoice_cursor >= 0),
  last_sync_at timestamptz,
  last_error text check (char_length(last_error) <= 40),
  updated_at timestamptz not null default now()
);
insert into public.menao_einvoice_account (id) values (true) on conflict do nothing;

alter table public.menao_einvoice_account enable row level security;
revoke all on public.menao_einvoice_account from anon, authenticated;
grant select on public.menao_einvoice_account to authenticated;
create policy "menao_einvoice_account : lecture par l'équipe MENAO"
  on public.menao_einvoice_account for select to authenticated
  using ((select app.is_staff()));

-- ---------------------------------------------------------------------------------------------
-- 2. Factures envoyées par Menao France (image figée de la facture ou de l'avoir Stripe)
-- ---------------------------------------------------------------------------------------------
create table public.menao_invoices_out (
  id uuid primary key default gen_random_uuid(),
  stripe_id text not null unique check (stripe_id ~ '^(in|cn)_[A-Za-z0-9]{1,250}$'),
  kind text not null check (kind in ('facture', 'avoir')),
  artisan_id uuid references public.artisans (id) on delete set null,
  numero text not null check (char_length(numero) between 1 and 60),
  issued_on date not null,
  paid_on date,
  total_ht_cents bigint not null check (total_ht_cents between 0 and 1000000000),
  total_tva_cents bigint not null check (total_tva_cents between 0 and 1000000000),
  total_ttc_cents bigint not null check (total_ttc_cents between 0 and 1000000000),
  -- MenaoInvoiceSnapshot (@menao/core) : lignes, TVA par taux, lien du PDF de Stripe.
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  state text not null default 'a_envoyer' check (state in (
    'a_envoyer', 'sans_plateforme', 'en_correction', 'deposee', 'recue', 'prise_en_charge',
    'approuvee', 'litige', 'suspendue', 'refusee', 'rejetee', 'encaissee'
  )),
  platform_invoice_id bigint unique,
  recipient text check (char_length(recipient) between 1 and 80),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text check (char_length(last_error) <= 40),
  reason_code text check (char_length(reason_code) <= 40),
  client_note text check (char_length(client_note) <= 300),
  sent_at timestamptz,
  encaissee_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index menao_invoices_out_state_idx on public.menao_invoices_out (state, created_at);
create index menao_invoices_out_issued_idx on public.menao_invoices_out (issued_on desc);
create index menao_invoices_out_artisan_idx on public.menao_invoices_out (artisan_id, issued_on desc);
create trigger menao_invoices_out_set_updated_at
  before update on public.menao_invoices_out
  for each row execute function app.set_updated_at();

alter table public.menao_invoices_out enable row level security;
revoke all on public.menao_invoices_out from anon, authenticated;
grant select on public.menao_invoices_out to authenticated;
create policy "menao_invoices_out : lecture par l'équipe MENAO et l'entreprise facturée"
  on public.menao_invoices_out for select to authenticated
  using ((select app.is_staff()) or artisan_id = (select app.my_manager_artisan_id()));

-- ---------------------------------------------------------------------------------------------
-- 3. Factures reçues par Menao France (ses fournisseurs français)
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('menao-einvoices', 'menao-einvoices', false, 10485760,
   array['application/pdf', 'application/xml', 'text/xml'])
on conflict (id) do nothing;

create policy "menao-einvoices : lecture par l'équipe MENAO"
  on storage.objects for select to authenticated
  using (bucket_id = 'menao-einvoices' and (select app.is_staff()));

create table public.menao_invoices_in (
  id uuid primary key default gen_random_uuid(),
  platform_invoice_id text not null unique check (platform_invoice_id ~ '^[0-9]{1,15}$'),
  format text not null check (format in ('facturx', 'cii', 'ubl')),
  is_credit_note boolean not null default false,
  numero text not null check (char_length(numero) between 1 and 60),
  supplier_name text not null check (char_length(supplier_name) between 1 and 120),
  supplier_siren text check (supplier_siren ~ '^[0-9]{9}$'),
  issued_on date not null,
  total_ht_cents bigint check (total_ht_cents between -1000000000 and 1000000000),
  total_tva_cents bigint check (total_tva_cents between -1000000000 and 1000000000),
  total_ttc_cents bigint not null check (total_ttc_cents between -1000000000 and 1000000000),
  -- Fichier d'origine et copie lisible (menao-einvoices/<id>/…).
  original_path text not null,
  original_mime text not null,
  pdf_path text not null,
  -- Prise en charge toute seule (décision 6) ; refus par un admin, avec un motif.
  status text not null default 'prise_en_charge' check (status in ('prise_en_charge', 'refusee')),
  refusal_reason text check (
    refusal_reason in ('prix', 'deja_payee', 'pas_pour_nous', 'doublon', 'autre')
  ),
  refusal_note text check (char_length(refusal_note) between 1 and 300),
  refused_at timestamptz,
  -- Statut à renvoyer au fournisseur par la plateforme, puis la date d'envoi.
  status_to_send text check (status_to_send in ('recue', 'refusee')),
  status_sent_at timestamptz,
  status_attempts integer not null default 0 check (status_attempts >= 0),
  status_error text check (char_length(status_error) <= 40),
  created_at timestamptz not null default now(),
  constraint menao_invoices_in_refus check (
    (status = 'refusee') = (refusal_reason is not null and refused_at is not null)
  )
);
create index menao_invoices_in_issued_idx on public.menao_invoices_in (issued_on desc);
create index menao_invoices_in_to_send_idx on public.menao_invoices_in (created_at)
  where status_to_send is not null;

alter table public.menao_invoices_in enable row level security;
revoke all on public.menao_invoices_in from anon, authenticated;
grant select on public.menao_invoices_in to authenticated;
create policy "menao_invoices_in : lecture par l'équipe MENAO"
  on public.menao_invoices_in for select to authenticated
  using ((select app.is_staff()));

-- ---------------------------------------------------------------------------------------------
-- 4. Webhook Stripe (clé de service) : facture finalisée, payée, ou avoir
-- ---------------------------------------------------------------------------------------------
/**
 * Garde l'image figée d'une facture ou d'un avoir Stripe. Créée seulement interrupteur ouvert
 * (rien n'est renvoyé pour les factures d'avant l'ouverture) ; tant qu'elle n'est pas partie, sa
 * nouvelle image remplace l'ancienne (payée entre-temps…) ; une fois partie, seul le paiement est
 * noté. Renvoie « nouvelle », « maj », « fermee » ou « ignoree ».
 */
create function public.menao_invoice_upsert(p_snapshot jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s jsonb := coalesce(p_snapshot, '{}'::jsonb);
  v_row public.menao_invoices_out;
  v_artisan uuid;
begin
  if jsonb_typeof(v_s) <> 'object' or coalesce(v_s ->> 'stripe_id', '') = ''
    or (v_s ->> 'total_ttc_cents')::bigint < 0 or (v_s ->> 'total_ht_cents')::bigint < 0 then
    return 'ignoree';
  end if;
  select * into v_row from public.menao_invoices_out o
  where o.stripe_id = v_s ->> 'stripe_id'
  for update;
  if found then
    if v_row.platform_invoice_id is null and v_row.state in ('a_envoyer', 'en_correction') then
      update public.menao_invoices_out
      set snapshot = v_s,
          paid_on = nullif(v_s ->> 'paid_on', '')::date,
          total_ht_cents = (v_s ->> 'total_ht_cents')::bigint,
          total_tva_cents = (v_s ->> 'total_tva_cents')::bigint,
          total_ttc_cents = (v_s ->> 'total_ttc_cents')::bigint
      where id = v_row.id;
    elsif v_row.paid_on is null and nullif(v_s ->> 'paid_on', '') is not null then
      update public.menao_invoices_out
      set paid_on = (v_s ->> 'paid_on')::date
      where id = v_row.id;
    end if;
    return 'maj';
  end if;
  if not app.setting_enabled('factures_menao_actives') then
    return 'fermee';
  end if;
  select a.id into v_artisan from public.artisans a
  where a.stripe_customer_id = v_s ->> 'customer';
  insert into public.menao_invoices_out (
    stripe_id, kind, artisan_id, numero, issued_on, paid_on, total_ht_cents, total_tva_cents,
    total_ttc_cents, snapshot
  ) values (
    v_s ->> 'stripe_id',
    v_s ->> 'kind',
    v_artisan,
    pg_catalog.left(btrim(v_s ->> 'numero'), 60),
    (v_s ->> 'issued_on')::date,
    nullif(v_s ->> 'paid_on', '')::date,
    (v_s ->> 'total_ht_cents')::bigint,
    (v_s ->> 'total_tva_cents')::bigint,
    (v_s ->> 'total_ttc_cents')::bigint,
    v_s
  )
  on conflict (stripe_id) do nothing;
  return 'nouvelle';
end;
$$;
revoke execute on function public.menao_invoice_upsert(jsonb) from public, anon, authenticated;
grant execute on function public.menao_invoice_upsert(jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 5. Relève (clé de service)
-- ---------------------------------------------------------------------------------------------
/** Factures à envoyer (5 tentatives au plus), avec l'acheteur et sa liaison éventuelle (lot B). */
create function public.menao_einvoice_outbox(p_limit integer default 25)
returns table (
  id uuid,
  stripe_id text,
  kind text,
  snapshot jsonb,
  attempts integer,
  last_error text,
  buyer jsonb,
  buyer_directory text,
  credited jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.stripe_id, o.kind, o.snapshot, o.attempts, o.last_error,
    case when a.id is not null then jsonb_build_object(
      'company', coalesce(nullif(btrim(a.raison_sociale), ''), a.nom_commercial),
      'siren', coalesce(a.siren, pg_catalog.left(a.siret, 9)),
      'vat_number', a.tva_intracom,
      'adresse', a.adresse_ligne,
      'code_postal', a.adresse_code_postal,
      'ville_nom', a.adresse_commune) end,
    case when c.status = 'reliee' then c.directory_identifier end,
    (select jsonb_build_object('numero', p.numero, 'issued_on', p.issued_on)
     from public.menao_invoices_out p
     where p.stripe_id = o.snapshot ->> 'credited_stripe_id')
  from public.menao_invoices_out o
  left join public.artisans a on a.id = o.artisan_id
  left join public.einvoice_connections c on c.artisan_id = o.artisan_id
  where o.state in ('a_envoyer', 'en_correction') and o.attempts < 5
  order by o.issued_on, o.created_at
  limit greatest(1, least(coalesce(p_limit, 25), 100))
$$;
revoke execute on function public.menao_einvoice_outbox(integer) from public, anon, authenticated;
grant execute on function public.menao_einvoice_outbox(integer) to service_role;

/**
 * Factures déposées et payées dont « Encaissée » reste à renvoyer (prestations de services, TVA
 * à l'encaissement : décision 5, TODO(legal) plus haut).
 */
create function public.menao_einvoice_cash_items()
returns table (id uuid, platform_invoice_id bigint, paid_on date, vat_breakdown jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.platform_invoice_id, o.paid_on, o.snapshot -> 'vat_breakdown'
  from public.menao_invoices_out o
  where o.platform_invoice_id is not null
    and o.encaissee_sent_at is null
    and o.kind = 'facture'
    and o.paid_on is not null
    and o.total_ttc_cents > 0
    and o.state not in ('refusee', 'rejetee', 'encaissee', 'en_correction')
  order by o.paid_on
  limit 50
$$;
revoke execute on function public.menao_einvoice_cash_items() from public, anon, authenticated;
grant execute on function public.menao_einvoice_cash_items() to service_role;

/**
 * Facture reçue par Menao France, une fois ses fichiers rangés : « Prise en charge » à renvoyer.
 * Renvoie « nouvelle », « deja » ou « autre_destinataire » (SIREN de l'acheteur différent).
 */
create function public.menao_add_received_invoice(
  p_id uuid,
  p_platform_invoice_id text,
  p_format text,
  p_original_path text,
  p_original_mime text,
  p_pdf_path text,
  p_record jsonb,
  p_columns jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r jsonb := coalesce(p_record, '{}'::jsonb);
  v_c jsonb := coalesce(p_columns, '{}'::jsonb);
  v_siren text := (select a.company_number from public.menao_einvoice_account a);
begin
  if exists (
    select 1 from public.menao_invoices_in i where i.platform_invoice_id = p_platform_invoice_id
  ) then
    return 'deja';
  end if;
  if nullif(v_r ->> 'buyer_siren', '') is not null and v_siren is not null
    and v_r ->> 'buyer_siren' <> v_siren then
    return 'autre_destinataire';
  end if;
  if pg_catalog.left(p_original_path, 37) <> p_id::text || '/'
    or pg_catalog.left(p_pdf_path, 37) <> p_id::text || '/' then
    raise exception 'piece_invalide' using errcode = '22023';
  end if;
  insert into public.menao_invoices_in (
    id, platform_invoice_id, format, is_credit_note, numero, supplier_name, supplier_siren,
    issued_on, total_ht_cents, total_tva_cents, total_ttc_cents, original_path, original_mime,
    pdf_path, status_to_send
  ) values (
    p_id,
    p_platform_invoice_id,
    p_format,
    coalesce((v_r ->> 'is_credit_note')::boolean, false),
    pg_catalog.left(btrim(v_r ->> 'number'), 60),
    pg_catalog.left(btrim(v_r ->> 'supplier_name'), 120),
    nullif(v_r ->> 'supplier_siren', ''),
    (v_r ->> 'issued_on')::date,
    nullif(v_c ->> 'total_ht_cents', '')::bigint,
    nullif(v_c ->> 'total_tva_cents', '')::bigint,
    (v_r ->> 'total_ttc_cents')::bigint,
    p_original_path,
    p_original_mime,
    p_pdf_path,
    'recue'
  );
  return 'nouvelle';
end;
$$;
revoke execute on function public.menao_add_received_invoice(uuid, text, text, text, text, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.menao_add_received_invoice(uuid, text, text, text, text, text, jsonb, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------------------------
-- 6. Admin
-- ---------------------------------------------------------------------------------------------
-- « Renvoyer » une facture corrigée (nouvelle série de 5 tentatives).
create function public.admin_menao_invoice_retry(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_admin() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  update public.menao_invoices_out
  set state = 'a_envoyer', attempts = 0, last_error = null
  where id = p_id and state in ('en_correction', 'a_envoyer', 'rejetee')
    and platform_invoice_id is null;
  if not found then
    raise exception 'non_renvoyable' using errcode = 'P0001';
  end if;
  perform app.audit('factures_menao.renvoi', 'menao_invoices_out', p_id);
end;
$$;
revoke execute on function public.admin_menao_invoice_retry(uuid) from public, anon;
grant execute on function public.admin_menao_invoice_retry(uuid) to authenticated;

-- Refus d'une facture reçue, avec un motif : « Refusée » renvoyé au fournisseur.
create function public.admin_menao_invoice_refuse(p_id uuid, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_admin() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if p_reason is null
    or p_reason not in ('prix', 'deja_payee', 'pas_pour_nous', 'doublon', 'autre') then
    raise exception 'Choisissez pourquoi vous refusez cette facture' using errcode = '22023';
  end if;
  update public.menao_invoices_in
  set status = 'refusee',
      refusal_reason = p_reason,
      refusal_note = nullif(pg_catalog.left(btrim(p_note), 300), ''),
      refused_at = now(),
      status_to_send = 'refusee',
      status_sent_at = null,
      status_attempts = 0,
      status_error = null
  where id = p_id and status = 'prise_en_charge';
  if not found then
    raise exception 'facture_inconnue' using errcode = 'P0002';
  end if;
  perform app.audit('factures_menao.refus', 'menao_invoices_in', p_id,
    jsonb_build_object('motif', p_reason));
end;
$$;
revoke execute on function public.admin_menao_invoice_refuse(uuid, text, text) from public, anon;
grant execute on function public.admin_menao_invoice_refuse(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 7. Chez l'artisan relié par MENAO : la facture de MENAO rangée toute seule (décision 7)
-- ---------------------------------------------------------------------------------------------
/**
 * Facture reçue dont le vendeur est Menao France : validée aussitôt en dépense (déjà payée par
 * carte, catégorie « Logiciel et abonnements », sans chantier) ; la pièce quitte « À vérifier ».
 */
create function app.menao_invoice_auto_validate(p_received_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.received_einvoices;
  v_p public.expense_pieces;
  v_id uuid;
  v_menao text := (select a.company_number from public.menao_einvoice_account a);
begin
  select * into v_r from public.received_einvoices r where r.id = p_received_id;
  if not found or v_menao is null or v_r.supplier_siren is distinct from v_menao
    or v_r.status <> 'recue' then
    return;
  end if;
  select * into v_p from public.expense_pieces e where e.id = v_r.piece_id;
  if not found or v_p.issued_on is null or v_p.total_ht_cents is null
    or v_p.total_tva_cents is null then
    return;
  end if;
  insert into public.expenses (
    artisan_id, chantier_id, title, supplier_name, reference, kind, category, issued_on, due_on,
    paid_on, total_ht_cents, total_tva_cents, origin, document_path, document_mime
  ) values (
    v_r.artisan_id,
    null,
    case when v_r.is_credit_note then 'Avoir MENAO' else 'Abonnement MENAO' end,
    v_p.supplier_name,
    v_p.reference,
    coalesce(v_p.kind, 'facture'),
    'abonnements',
    v_p.issued_on,
    null,
    case when v_r.is_credit_note then null else v_p.issued_on end,
    v_p.total_ht_cents,
    v_p.total_tva_cents,
    'facture_electronique',
    v_p.document_path,
    v_p.document_mime
  )
  returning id into v_id;
  update public.received_einvoices
  set status = 'validee', expense_id = v_id
  where id = v_r.id;
  delete from public.expense_pieces where id = v_p.id;
end;
$$;
revoke execute on function app.menao_invoice_auto_validate(uuid) from public, anon, authenticated;

-- add_received_einvoice complétée en place (texte attendu vérifié, sinon la migration échoue).
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef(
    'public.add_received_einvoice(uuid, text, text, text, text, text, text, jsonb, jsonb)'::regprocedure);
  v_end constant text := $a$    v_piece
  );
  return 'nouvelle';$a$;
begin
  if pg_catalog.strpos(v_def, v_end) = 0 then
    raise exception 'add_received_einvoice : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_end, $b$    v_piece
  );
  perform app.menao_invoice_auto_validate(v_id);
  return 'nouvelle';$b$);
end;
$do$;

-- ---------------------------------------------------------------------------------------------
-- 8. Relève : aussi quand seules les factures de MENAO sont ouvertes
-- ---------------------------------------------------------------------------------------------
create or replace function app.dispatch_einvoice_sync()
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
  if not (
    (app.setting_enabled('factures_electroniques_actives') and exists (
      select 1 from public.einvoice_connections c
      where c.status in ('en_cours', 'transfert', 'reliee', 'ailleurs')
    ))
    or app.setting_enabled('factures_menao_actives')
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
