-- Factures électroniques reçues (lot 119, lot C « réception », F-312, ADR 0503). Les factures des
-- fournisseurs arrivent par la plateforme agréée (SUPER PDP, branchée au lot B) et tombent dans
-- Dépenses › À vérifier (expense_pieces, source « facture_electronique »), déjà lues : montants,
-- TVA, échéance et lignes viennent du fournisseur et ne se modifient pas. L'artisan choisit le
-- chantier et valide, ou refuse la facture (statut renvoyé au fournisseur par la plateforme).
--
-- Le registre `received_einvoices` garde chaque facture reçue (fichier d'origine compris, dans
-- l'espace privé einvoice-originals) après la validation ou le refus : rien ne s'y efface.
--
-- Droits (ADR 0466) : l'argent est au patron seul. Lui seul lit le registre et les fichiers
-- d'origine ; écritures par les fonctions ci-dessous (Edge Function einvoice-receive, clé de
-- service). Interrupteur fermé tant que la plateforme n'est pas branchée.
--
-- TODO(legal) : durée et forme de conservation des factures reçues (fichier d'origine ou PDF
-- lisible, 10 ans ?) ; statut « Payée » à renvoyer ou non au fournisseur (questions 11 et 12 du
-- document pour l'expert-comptable).

insert into public.platform_settings (key, value) values ('factures_electroniques_actives', 'false')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------
-- Fichiers d'origine (Factur-X, UBL, CII) : espace privé, lecture par le patron, aucune
-- suppression par l'artisan (dépôt par la clé de service seulement).
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('einvoice-originals', 'einvoice-originals', false, 10485760,
   array['application/pdf', 'application/xml', 'text/xml'])
on conflict (id) do nothing;

create policy "einvoice-originals : lecture par le patron"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'einvoice-originals'
    and (storage.foldername(name))[1] = (select app.my_owned_artisan_id())::text
  );

-- ---------------------------------------------------------------------------------------------
-- Registre des factures reçues
-- ---------------------------------------------------------------------------------------------
create table public.received_einvoices (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- Plateforme qui l'a transmise et son identifiant chez elle (« test » : import d'essai).
  platform text not null check (platform in ('superpdp', 'test')),
  platform_invoice_id text not null check (char_length(platform_invoice_id) between 1 and 100),
  format text not null check (format in ('facturx', 'cii', 'ubl')),
  is_credit_note boolean not null default false,
  number text not null check (char_length(number) between 1 and 60),
  supplier_name text not null check (char_length(supplier_name) between 1 and 120),
  supplier_siren text check (supplier_siren ~ '^[0-9]{9}$'),
  supplier_vat_number text check (char_length(supplier_vat_number) between 4 and 20),
  -- Facture citée par un avoir.
  preceding_invoice text check (char_length(preceding_invoice) between 1 and 60),
  issued_on date not null,
  total_ttc_cents bigint not null check (total_ttc_cents between -1000000000 and 1000000000),
  -- Fichier d'origine (einvoice-originals/<artisan_id>/<id>/…).
  original_path text not null,
  original_mime text not null,
  -- reçue → validée (devenue une dépense) ou refusée.
  status text not null default 'recue' check (status in ('recue', 'validee', 'refusee')),
  refusal_reason text check (
    refusal_reason in ('prix', 'deja_payee', 'pas_pour_nous', 'doublon', 'autre')
  ),
  refusal_note text check (char_length(refusal_note) between 1 and 300),
  refused_at timestamptz,
  -- Statut à renvoyer au fournisseur par la plateforme (lot B), puis la date d'envoi.
  status_to_send text check (status_to_send in ('recue', 'refusee')),
  status_sent_at timestamptz,
  piece_id uuid unique references public.expense_pieces (id) on delete set null,
  expense_id uuid references public.expenses (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (platform, platform_invoice_id),
  constraint received_einvoices_refus check (
    (status = 'refusee') = (refusal_reason is not null and refused_at is not null)
  )
);
create index received_einvoices_artisan_idx on public.received_einvoices (artisan_id, created_at desc);
create index received_einvoices_to_send_idx on public.received_einvoices (created_at)
  where status_to_send is not null;

alter table public.received_einvoices enable row level security;
revoke all on public.received_einvoices from anon, authenticated;
grant select on public.received_einvoices to authenticated;
create policy "received_einvoices : lecture par le patron"
  on public.received_einvoices for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));

-- ---------------------------------------------------------------------------------------------
-- Avoir d'un fournisseur : dépense négative (pièce et dépense), seulement pour le type « avoir ».
-- ---------------------------------------------------------------------------------------------
alter table public.expense_pieces
  drop constraint expense_pieces_total_ht_cents_check,
  drop constraint expense_pieces_total_tva_cents_check,
  add constraint expense_pieces_total_ht_cents_check
    check (total_ht_cents between -1000000000 and 1000000000),
  add constraint expense_pieces_total_tva_cents_check
    check (total_tva_cents between -1000000000 and 1000000000),
  add constraint expense_pieces_signe check (
    case when kind = 'avoir' then total_ht_cents <= 0 and total_tva_cents <= 0
         else coalesce(total_ht_cents, 0) >= 0 and coalesce(total_tva_cents, 0) >= 0 end
  );
alter table public.expenses
  drop constraint expenses_total_ht_cents_check,
  drop constraint expenses_total_tva_cents_check,
  add constraint expenses_total_ht_cents_check
    check (total_ht_cents between -1000000000 and 1000000000),
  add constraint expenses_total_tva_cents_check
    check (total_tva_cents between -1000000000 and 1000000000),
  add constraint expenses_signe check (
    case when kind = 'avoir' then total_ht_cents <= 0 and total_tva_cents <= 0
         else total_ht_cents >= 0 and total_tva_cents >= 0 end
  );

-- ---------------------------------------------------------------------------------------------
-- Dépense tirée d'une facture électronique : ce qui vient du fournisseur ne se modifie plus.
-- ---------------------------------------------------------------------------------------------
create function app.expense_einvoice_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.origin = 'facture_electronique' and (
    new.origin is distinct from old.origin
    or new.supplier_name is distinct from old.supplier_name
    or new.reference is distinct from old.reference
    or new.kind is distinct from old.kind
    or new.issued_on is distinct from old.issued_on
    or new.total_ht_cents is distinct from old.total_ht_cents
    or new.total_tva_cents is distinct from old.total_tva_cents
  ) then
    raise exception 'Les montants d''une facture électronique viennent du fournisseur : ils ne se modifient pas'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function app.expense_einvoice_locked() from public, anon, authenticated;

create trigger expenses_einvoice_locked
  before update on public.expenses
  for each row execute function app.expense_einvoice_locked();

-- ---------------------------------------------------------------------------------------------
-- Arrivée d'une facture (Edge Function einvoice-receive, clé de service), une fois le fichier
-- d'origine rangé et la pièce lisible (PDF) déposée dans « À vérifier ».
--  - `p_record` : identité du document (einvoiceRecord, @menao/core) ;
--  - `p_columns` : colonnes de la pièce (einvoicePieceColumns).
-- Renvoie « nouvelle », « deja » (même plateforme et même identifiant : rien de créé),
-- « autre_destinataire » (le SIREN de l'acheteur n'est pas celui de l'entreprise) ou
-- « fermee » (interrupteur fermé, entreprise inconnue ou fermée).
-- ---------------------------------------------------------------------------------------------
create function public.add_received_einvoice(
  p_artisan_id uuid,
  p_platform text,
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
  v_siren text;
  v_r jsonb := coalesce(p_record, '{}'::jsonb);
  v_c jsonb := coalesce(p_columns, '{}'::jsonb);
  v_id uuid := gen_random_uuid();
  v_piece uuid;
begin
  select pg_catalog.left(a.siret, 9) into v_siren from public.artisans a
  where a.id = p_artisan_id and a.status in ('valide', 'suspendu', 'radie');
  if not found or not app.setting_enabled('factures_electroniques_actives') then
    return 'fermee';
  end if;
  if exists (
    select 1 from public.received_einvoices r
    where r.platform = p_platform and r.platform_invoice_id = p_platform_invoice_id
  ) then
    return 'deja';
  end if;
  if nullif(v_r ->> 'buyer_siren', '') is not null and v_r ->> 'buyer_siren' is distinct from v_siren then
    return 'autre_destinataire';
  end if;
  if p_original_path is null
    or pg_catalog.left(p_original_path, 37) <> p_artisan_id::text || '/'
    or p_pdf_path is null
    or pg_catalog.left(p_pdf_path, 48) <> p_artisan_id::text || '/a-verifier/' then
    raise exception 'piece_invalide' using errcode = '22023';
  end if;
  if (select count(*) from public.expense_pieces e where e.artisan_id = p_artisan_id) >= 300 then
    raise exception 'boite_pleine' using errcode = '54000';
  end if;

  insert into public.expense_pieces (
    artisan_id, source, chantier_hint, is_read, title, supplier_name, reference, kind, category,
    issued_on, due_on, paid, total_ht_cents, total_tva_cents, lines, document_path, document_mime
  ) values (
    p_artisan_id,
    'facture_electronique',
    case when jsonb_typeof(v_c -> 'chantier_hint') = 'object' then v_c -> 'chantier_hint' end,
    true,
    null,
    pg_catalog.left(btrim(v_c ->> 'supplier_name'), 120),
    pg_catalog.left(btrim(v_c ->> 'reference'), 60),
    (v_c ->> 'kind')::public.expense_kind,
    null,
    (v_c ->> 'issued_on')::date,
    nullif(v_c ->> 'due_on', '')::date,
    coalesce((v_c ->> 'paid')::boolean, false),
    (v_c ->> 'total_ht_cents')::bigint,
    (v_c ->> 'total_tva_cents')::bigint,
    case when jsonb_typeof(v_c -> 'lines') = 'array' then v_c -> 'lines' else '[]'::jsonb end,
    p_pdf_path,
    'application/pdf'
  )
  returning id into v_piece;

  insert into public.received_einvoices (
    id, artisan_id, platform, platform_invoice_id, format, is_credit_note, number, supplier_name,
    supplier_siren, supplier_vat_number, preceding_invoice, issued_on, total_ttc_cents,
    original_path, original_mime, status_to_send, piece_id
  ) values (
    v_id,
    p_artisan_id,
    p_platform,
    p_platform_invoice_id,
    p_format,
    coalesce((v_r ->> 'is_credit_note')::boolean, false),
    pg_catalog.left(btrim(v_r ->> 'number'), 60),
    pg_catalog.left(btrim(v_r ->> 'supplier_name'), 120),
    nullif(v_r ->> 'supplier_siren', ''),
    nullif(pg_catalog.left(btrim(v_r ->> 'supplier_vat_number'), 20), ''),
    nullif(pg_catalog.left(btrim(v_r ->> 'preceding_invoice'), 60), ''),
    (v_r ->> 'issued_on')::date,
    (v_r ->> 'total_ttc_cents')::bigint,
    p_original_path,
    p_original_mime,
    'recue',
    v_piece
  );
  return 'nouvelle';
end;
$$;
revoke execute on function public.add_received_einvoice(uuid, text, text, text, text, text, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.add_received_einvoice(uuid, text, text, text, text, text, text, jsonb, jsonb)
  to service_role;

-- Le patron est prévenu une fois par relève : « n factures fournisseurs reçues ». Application et
-- push, jamais d'e-mail ; pour lui seul.
create function public.notify_received_einvoices(
  p_artisan_id uuid,
  p_count integer,
  p_total_cents bigint,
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
  if v_owner is null or coalesce(p_count, 0) < 1 then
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
  perform app.notify(v_owner, 'factures_electroniques_recues'::public.notification_type,
    jsonb_build_object('nombre', least(p_count, 999), 'montant', p_total_cents, 'fournisseurs', v_suppliers));
  return true;
end;
$$;
revoke execute on function public.notify_received_einvoices(uuid, integer, bigint, text[])
  from public, anon, authenticated;
grant execute on function public.notify_received_einvoices(uuid, integer, bigint, text[]) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Refus par le patron : la pièce quitte « À vérifier », la facture reste au registre, marquée
-- refusée, et le statut « Refusée » attend d'être renvoyé au fournisseur. Renvoie le chemin du
-- PDF lisible, que l'appelant retire (comme artisan_dismiss_expense_piece) ; le fichier
-- d'origine reste.
-- ---------------------------------------------------------------------------------------------
create function public.artisan_refuse_einvoice(p_piece_id uuid, p_reason text, p_note text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_path text;
begin
  if v_artisan is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if p_reason is null
    or p_reason not in ('prix', 'deja_payee', 'pas_pour_nous', 'doublon', 'autre') then
    raise exception 'Choisissez pourquoi vous refusez cette facture' using errcode = '22023';
  end if;
  update public.received_einvoices r
  set status = 'refusee',
      refusal_reason = p_reason,
      refusal_note = nullif(pg_catalog.left(btrim(p_note), 300), ''),
      refused_at = now(),
      status_to_send = 'refusee',
      status_sent_at = null
  where r.piece_id = p_piece_id and r.artisan_id = v_artisan and r.status = 'recue';
  if not found then
    raise exception 'piece_inconnue' using errcode = 'P0002';
  end if;
  delete from public.expense_pieces
  where id = p_piece_id and artisan_id = v_artisan
  returning document_path into v_path;
  return v_path;
end;
$$;
revoke execute on function public.artisan_refuse_einvoice(uuid, text, text) from public, anon;
grant execute on function public.artisan_refuse_einvoice(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Validation : montants, fournisseur, numéro, date et lignes repris de la facture reçue même si
-- le formulaire a été ouvert ; la dépense est marquée « facture électronique » et le registre
-- pointe vers elle. Mise à l'écart : refusée pour une facture électronique (on la refuse).
-- Fonctions complétées en place (texte attendu vérifié, sinon la migration échoue).
-- ---------------------------------------------------------------------------------------------
do $do$
declare
  v_def text := pg_catalog.pg_get_functiondef(
    'public.artisan_validate_expense_piece(uuid, uuid, jsonb, jsonb)'::regprocedure);
  v_origin constant text := $a$  v_origin := case when v_piece.is_read then 'lecture_ia' else 'manuelle' end;$a$;
  v_delete text := $a$  delete from public.expense_pieces where id = v_piece.id;$a$;
begin
  if pg_catalog.strpos(v_def, v_origin) = 0 or pg_catalog.strpos(v_def, v_delete) = 0 then
    raise exception 'artisan_validate_expense_piece : texte attendu introuvable';
  end if;
  v_def := pg_catalog.replace(v_def, v_origin, v_origin || $b$
  if v_piece.source = 'facture_electronique' and p_expense is not null then
    p_expense := p_expense || jsonb_build_object(
      'supplier_name', v_piece.supplier_name,
      'reference', v_piece.reference,
      'kind', v_piece.kind,
      'issued_on', v_piece.issued_on,
      'total_ht_cents', v_piece.total_ht_cents,
      'total_tva_cents', v_piece.total_tva_cents
    );
    p_lines := v_piece.lines;
  end if;$b$);
  v_def := pg_catalog.replace(v_def, v_delete, $b$  if v_piece.source = 'facture_electronique' then
    update public.expenses set origin = 'facture_electronique' where id = v_id;
    update public.received_einvoices
    set status = 'validee', expense_id = v_id
    where piece_id = v_piece.id;
  end if;
$b$ || v_delete);
  execute v_def;

  v_def := pg_catalog.pg_get_functiondef(
    'public.artisan_dismiss_expense_piece(uuid)'::regprocedure);
  v_delete := $a$  delete from public.expense_pieces
  where id = p_piece_id and artisan_id = v_artisan
  returning document_path into v_path;$a$;
  if pg_catalog.strpos(v_def, v_delete) = 0 then
    raise exception 'artisan_dismiss_expense_piece : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_delete, $b$  if exists (
    select 1 from public.expense_pieces e
    where e.id = p_piece_id and e.artisan_id = v_artisan and e.source = 'facture_electronique'
  ) then
    raise exception 'Une facture électronique ne s''écarte pas : refusez-la' using errcode = '22023';
  end if;
$b$ || v_delete);

  -- « Factures reçues » : application et push, jamais d'e-mail.
  v_def := pg_catalog.pg_get_functiondef('app.email_wanted(uuid, public.notification_type)'::regprocedure);
  if pg_catalog.strpos(v_def, $a$'factures_email_recues')$a$) = 0 then
    raise exception 'app.email_wanted : texte attendu introuvable';
  end if;
  execute pg_catalog.replace(v_def, $a$'factures_email_recues')$a$,
    $a$'factures_email_recues', 'factures_electroniques_recues')$a$);
end;
$do$;
