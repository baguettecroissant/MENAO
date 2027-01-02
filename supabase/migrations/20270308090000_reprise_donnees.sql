-- F-519 (ADR 0676) : reprendre les données d'un autre logiciel. L'artisan dépose ses fichiers (Excel,
-- CSV, PDF, photos) dans un espace privé, la fonction data-import les trie et les lit, il vérifie,
-- puis tout s'ajoute ici : clients, prix, devis en cours, anciennes factures. Ouvert à toutes les
-- offres. Une reprise s'annule d'un bloc : ce qu'il a modifié depuis reste.
-- Une ancienne facture n'entre jamais dans public.invoices : la numérotation de MENAO n'est pas
-- touchée, et rien n'est déclaré une seconde fois.

-- ---------------------------------------------------------------------------
-- Importer ses prix : toutes les offres
-- ---------------------------------------------------------------------------
update public.plans
set limites = jsonb_set(limites, '{agents,import_catalogue}', 'true')
where code in ('base', 'logiciel');

-- ---------------------------------------------------------------------------
-- Une reprise et ses fichiers
-- ---------------------------------------------------------------------------
create table public.data_imports (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  source text not null check (source in ('obat', 'tolteck', 'batappli', 'ebp', 'vertuoza',
    'costructor', 'batigest', 'progbat', 'henrri', 'excel', 'autre')),
  status text not null default 'en_cours' check (status in ('en_cours', 'terminee', 'annulee')),
  -- Réponses qui valent pour toute la reprise (prix déjà présents, piles vérifiées).
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 20000),
  -- Ce qui a été ajouté ou complété.
  counts jsonb not null default '{}' check (jsonb_typeof(counts) = 'object'),
  -- Ce qui a été changé sur des fiches ou des prix déjà là, pour pouvoir le défaire.
  replaced jsonb not null default '[]' check (jsonb_typeof(replaced) = 'array'),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index data_imports_une_en_cours on public.data_imports (artisan_id) where status = 'en_cours';
create index data_imports_artisan_idx on public.data_imports (artisan_id, created_at desc);
create trigger data_imports_set_updated_at before update on public.data_imports
  for each row execute function app.set_updated_at();

create table public.data_import_files (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.data_imports (id) on delete cascade,
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  -- « <artisan>/<reprise>/<uuid>.<ext> ».
  path text not null unique check (char_length(path) <= 200),
  name text not null check (char_length(name) between 1 and 300),
  -- Le fichier choisi par l'artisan : l'archive ZIP d'où vient celui-ci, ou lui-même.
  lot text not null check (char_length(lot) between 1 and 300),
  size_bytes integer not null check (size_bytes between 1 and 15728640),
  kind text check (kind in ('clients', 'prix', 'devis', 'factures', 'autre')),
  status text not null default 'depose' check (status in ('depose', 'lu', 'repris')),
  reason text check (reason in ('illisible', 'achat', 'liste', 'prix_pdf', 'clients_pdf',
    'trop_de_pages', 'decoupe', 'autre')),
  -- Ce que MENAO a lu (jamais modifié par l'écran) et ce que l'artisan a répondu.
  reading jsonb,
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 200000),
  -- Lignes déjà reprises : une reprise en deux fois n'ajoute rien deux fois.
  done_lines integer[] not null default '{}',
  chantier_id uuid references public.chantiers (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index data_import_files_import_idx on public.data_import_files (import_id, kind, status);
create index data_import_files_artisan_idx on public.data_import_files (artisan_id);
create index data_import_files_chantier_idx on public.data_import_files (chantier_id) where chantier_id is not null;
create trigger data_import_files_set_updated_at before update on public.data_import_files
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Les factures d'avant MENAO : rangées, jamais recréées
-- ---------------------------------------------------------------------------
create table public.archived_invoices (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  import_id uuid not null references public.data_imports (id),
  client_id uuid references public.clients (id) on delete set null,
  kind text not null check (kind in ('facture', 'avoir')),
  numero text check (char_length(numero) between 1 and 60),
  issued_on date,
  client_name text check (char_length(client_name) <= 160),
  title text check (char_length(title) <= 200),
  total_ttc_cents bigint check (total_ttc_cents between 0 and 1000000000),
  path text not null check (char_length(path) <= 200),
  created_at timestamptz not null default now()
);
-- La même facture déposée deux fois ne se range qu'une fois.
create unique index archived_invoices_numero_key on public.archived_invoices (artisan_id, kind, numero)
  where numero is not null;
create index archived_invoices_artisan_idx on public.archived_invoices (artisan_id, issued_on desc);
create index archived_invoices_import_idx on public.archived_invoices (import_id);
create index archived_invoices_client_idx on public.archived_invoices (client_id) where client_id is not null;

alter table public.data_imports enable row level security;
alter table public.data_import_files enable row level security;
alter table public.archived_invoices enable row level security;
revoke all on public.data_imports, public.data_import_files, public.archived_invoices from anon, authenticated;
grant select on public.data_imports, public.data_import_files, public.archived_invoices to authenticated;
grant insert (artisan_id, source), update (source, answers) on public.data_imports to authenticated;
grant insert (id, import_id, artisan_id, path, name, lot, size_bytes), update (answers), delete
  on public.data_import_files to authenticated;
grant all on public.data_imports, public.data_import_files, public.archived_invoices to service_role;

create policy "data_imports : lecture par le patron" on public.data_imports
  for select to authenticated using (artisan_id = (select app.my_owned_artisan_id()));
create policy "data_imports : ouverture par le patron" on public.data_imports
  for insert to authenticated with check (artisan_id = (select app.my_owned_artisan_id()));
create policy "data_imports : réponses du patron" on public.data_imports
  for update to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) and status = 'en_cours')
  with check (artisan_id = (select app.my_owned_artisan_id()));

create policy "data_import_files : lecture par le patron" on public.data_import_files
  for select to authenticated using (artisan_id = (select app.my_owned_artisan_id()));
create policy "data_import_files : dépôt par le patron" on public.data_import_files
  for insert to authenticated
  with check (artisan_id = (select app.my_owned_artisan_id())
    and path like artisan_id::text || '/' || import_id::text || '/%'
    and exists (select 1 from public.data_imports i
      where i.id = import_id and i.artisan_id = data_import_files.artisan_id and i.status = 'en_cours'));
create policy "data_import_files : réponses du patron" on public.data_import_files
  for update to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) and status <> 'repris')
  with check (artisan_id = (select app.my_owned_artisan_id()));
create policy "data_import_files : retrait par le patron" on public.data_import_files
  for delete to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()) and status <> 'repris');

create policy "archived_invoices : lecture par le patron" on public.archived_invoices
  for select to authenticated using (artisan_id = (select app.my_owned_artisan_id()));

-- ---------------------------------------------------------------------------
-- Espace privé des fichiers
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('data-imports', 'data-imports', false, 15728640, array[
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv',
  'application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
create policy "data-imports : dépôt par le patron" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'data-imports'
    and (storage.foldername(name))[1] = (select app.my_owned_artisan_id())::text);
create policy "data-imports : lecture par le patron" on storage.objects
  for select to authenticated
  using (bucket_id = 'data-imports'
    and (storage.foldername(name))[1] = (select app.my_owned_artisan_id())::text);

-- Un fichier retiré, ou une reprise annulée : le fichier part à la corbeille, vidée par la fonction.
-- Une facture rangée garde le sien.
alter table public.assistant_trash drop constraint assistant_trash_bucket_check;
alter table public.assistant_trash add constraint assistant_trash_bucket_check
  check (bucket in ('assistant-files', 'expense-documents', 'chantier-photos', 'note-photos',
    'data-imports', 'quote-signatures'));
create function app.trash_import_file() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.archived_invoices a where a.path = old.path)
     and not exists (select 1 from public.data_import_files f where f.path = old.path) then
    insert into public.assistant_trash (bucket, path) values ('data-imports', old.path);
  end if;
  return null;
end;
$$;
revoke execute on function app.trash_import_file() from public, anon, authenticated;
create trigger data_import_files_trash after delete on public.data_import_files
  for each row execute function app.trash_import_file();
create trigger archived_invoices_trash after delete on public.archived_invoices
  for each row execute function app.trash_import_file();

-- ---------------------------------------------------------------------------
-- D'où vient une fiche, un prix, un devis
-- ---------------------------------------------------------------------------
alter table public.clients add column import_id uuid references public.data_imports (id);
alter table public.artisan_works add column import_id uuid references public.data_imports (id);
alter table public.artisan_supplies add column import_id uuid references public.data_imports (id);
alter table public.chantiers add column import_id uuid references public.data_imports (id);
alter table public.quotes add column import_id uuid references public.data_imports (id);
alter table public.payments add column import_id uuid references public.data_imports (id);
create index clients_import_idx on public.clients (import_id) where import_id is not null;
create index artisan_works_import_idx on public.artisan_works (import_id) where import_id is not null;
create index artisan_supplies_import_idx on public.artisan_supplies (import_id) where import_id is not null;
create index chantiers_import_idx on public.chantiers (import_id) where import_id is not null;
create index quotes_import_idx on public.quotes (import_id) where import_id is not null;
create index payments_import_idx on public.payments (import_id) where import_id is not null;

-- Un carnet d'un autre logiciel a rarement le SIREN de ses clients professionnels : la fiche entre
-- quand même, le SIREN est demandé avant le premier devis ou la première facture.
alter table public.clients drop constraint clients_pro_siren;
alter table public.clients add constraint clients_pro_siren
  check (kind <> 'pro' or siren is not null or import_id is not null);

create function app.require_client_siren() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid;
begin
  if tg_table_name = 'quotes' then
    select c.client_id into v_client from public.chantiers c where c.id = new.chantier_id;
  else
    v_client := new.client_id;
  end if;
  if exists (select 1 from public.clients cl where cl.id = v_client and cl.kind = 'pro' and cl.siren is null) then
    raise exception 'Ajoutez d''abord le SIREN de ce client, dans sa fiche.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function app.require_client_siren() from public, anon, authenticated;
create trigger quotes_client_siren before update of status on public.quotes
  for each row when (old.status = 'brouillon' and new.status in ('envoye', 'signe'))
  execute function app.require_client_siren();
create trigger invoices_client_siren before insert on public.invoices
  for each row when (new.kind = 'libre' and new.client_id is not null)
  execute function app.require_client_siren();

-- Un devis déjà signé ailleurs garde son numéro, sans durée ni date de début inventées. L'unicité des
-- numéros de MENAO ne dépend pas des siens.
alter table public.quotes drop constraint quotes_numero_check;
alter table public.quotes add constraint quotes_numero_check
  check (numero ~ '^DEVIS-[0-9]{4}-[0-9]{4,}(-v[0-9]{1,2})?$'
    or (import_id is not null and char_length(btrim(numero)) between 1 and 60));
alter table public.quotes drop constraint quotes_envoi_complet;
alter table public.quotes add constraint quotes_envoi_complet
  check (status = 'brouillon' or (numero is not null and sent_at is not null
    and payment_schedule is not null and document is not null
    and ((import_id is not null and status = 'signe')
      or (valid_until is not null and start_date is not null and duration_days is not null))));
alter table public.quotes drop constraint quotes_artisan_numero_key;
create unique index quotes_artisan_numero_key on public.quotes (artisan_id, numero)
  where import_id is null or status <> 'signe';
create unique index quotes_import_numero_key on public.quotes (artisan_id, numero)
  where import_id is not null and status = 'signe';

alter table public.ai_runs drop constraint ai_runs_function_name_check;
alter table public.ai_runs add constraint ai_runs_function_name_check
  check (function_name in (
    'analyze-need', 'transcribe', 'quote-from-voice', 'read-document', 'suggest-need',
    'describe-photo', 'read-expense', 'pro-assistant', 'client-assistant', 'commercial-copilot',
    'voice-assistant', 'artisan-assistant', 'read-dpgf', 'read-plan', 'read-catalog', 'plan-chat',
    'quote-draft', 'artisan-agent', 'quote-note', 'agent-memory', 'artisan-prepare',
    'chantier-assistant', 'assistant-speech', 'data-import'
  ));

-- ---------------------------------------------------------------------------
-- Un acompte déjà facturé ailleurs : déduit du solde, jamais facturé une seconde fois
-- ---------------------------------------------------------------------------
-- TODO(legal) : mention de la facture d'acompte d'un autre logiciel sur la facture finale, à faire
-- confirmer par le comptable ou l'avocate (ADR 0676).
create function app.imported_deposits(p_quote_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'numero', coalesce(p.reference, 'avant MENAO'),
    'kind', 'acompte',
    'paid_on', (p.paid_at at time zone 'Europe/Paris')::date,
    'total_ttc_cents', p.amount_cents,
    'avenant', null
  ) order by p.paid_at), '[]'::jsonb)
  from public.payments p
  where p.quote_id = p_quote_id and p.import_id is not null and p.status = 'paye'
$$;
create function app.imported_deposits_vat(p_quote_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(v), '[]'::jsonb)
  from public.payments p
  join public.quotes q on q.id = p.quote_id
  cross join lateral jsonb_array_elements(
    app.deposit_invoice_vat(q.vat_breakdown, q.total_ttc_cents, p.amount_cents)) v
  where p.quote_id = p_quote_id and p.import_id is not null and p.status = 'paye'
$$;
revoke execute on function app.imported_deposits(uuid), app.imported_deposits_vat(uuid)
  from public, anon, authenticated;

create or replace function app.create_payment_invoice(p_payment_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p public.payments;
  q public.quotes;
  v_id uuid;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_year smallint := extract(year from (now() at time zone 'Europe/Paris'))::smallint;
  v_number integer;
  v_numero text;
  v_vat jsonb;
  v_ht bigint;
  v_tva bigint;
  v_extra jsonb := '{}'::jsonb;
  v_trigger text;
begin
  select * into p from public.payments where id = p_payment_id;
  if not found or p.status <> 'paye' then
    return null;
  end if;
  select id into v_id from public.invoices where payment_id = p.id;
  if found then
    return v_id;
  end if;
  select * into q from public.quotes where id = p.quote_id;
  -- Retenue de garantie payée (lot 114) : pas de nouvelle facture.
  if p.kind::text = 'retenue' then
    return null;
  end if;
  v_trigger := case p.kind when 'acompte' then 'signature' when 'demarrage' then 'demarrage' when 'acompte_avenant' then 'avenant' else 'reception' end;

  if p.kind = 'acompte_avenant' then
    select jsonb_build_object('amendment', jsonb_build_object(
        'id', am.id,
        'number', am.number,
        'signed_on', (am.signed_at at time zone 'Europe/Paris')::date,
        'total_ht_cents', am.total_ht_cents,
        'total_tva_cents', am.total_tva_cents,
        'total_ttc_cents', am.total_ttc_cents,
        'deposit_percent', am.deposit_percent
      )), app.amendment_share_vat(am.vat_breakdown, p.amount_cents, 1)
    into v_extra, v_vat
    from public.quote_amendments am where am.id = p.amendment_id;
  elsif p.kind in ('acompte', 'demarrage') then
    v_vat := app.deposit_invoice_vat(q.vat_breakdown, q.total_ttc_cents, p.amount_cents);
  else
    -- Solde : lignes du devis, acomptes et avoirs déduits (TVA déjà facturée ou annulée).
    v_vat := app.balance_invoice_vat(app.contract_vat(q.id), (
      select coalesce(jsonb_agg(case when i.kind = 'avoir' and i.amendment_id is not null
        then jsonb_build_object('rateBp', (v ->> 'rateBp')::integer,
          'baseHtCents', -(v ->> 'baseHtCents')::bigint, 'tvaCents', -(v ->> 'tvaCents')::bigint)
        else v end), '[]'::jsonb)
      from public.invoices i, jsonb_array_elements(i.vat_breakdown) v
      where i.quote_id = q.id and (i.kind in ('acompte', 'demarrage', 'situation', 'acompte_avenant')
        or (i.kind = 'avoir' and i.amendment_id is not null)
        or (i.kind = 'avoir' and i.amendment_id is null and i.stripe_refund_id is null and not exists (
        select 1 from public.invoices o where o.id = i.credited_invoice_id and o.kind = 'situation')))
    ) || app.imported_deposits_vat(q.id));
    v_extra := app.amendments_invoice_extra(q.id) || jsonb_build_object(
      'lines', q.document -> 'lines',
      'quote_totals', jsonb_build_object(
        'total_ht_cents', q.total_ht_cents,
        'total_tva_cents', q.total_tva_cents,
        'total_ttc_cents', q.total_ttc_cents,
        'vat_breakdown', q.vat_breakdown
      ),
      'deposits', app.imported_deposits(q.id) || (
        select coalesce(jsonb_agg(jsonb_build_object(
          'numero', i.numero,
          'kind', i.kind,
          'paid_on', i.document #>> '{invoice,paid_on}',
          -- Avoir de trop-perçu : montant négatif (rendu au client, rajouté au reste).
          'total_ttc_cents', case when i.kind = 'avoir' and i.amendment_id is not null
            then -i.total_ttc_cents else i.total_ttc_cents end,
          'avenant', (select am.number from public.quote_amendments am where am.id = i.amendment_id)
        ) order by i.issued_on, i.numero), '[]'::jsonb)
        from public.invoices i
        where i.quote_id = q.id and (i.kind in ('acompte', 'demarrage', 'situation', 'acompte_avenant')
        or (i.kind = 'avoir' and i.amendment_id is not null)
        or (i.kind = 'avoir' and i.amendment_id is null and i.stripe_refund_id is null and not exists (
        select 1 from public.invoices o where o.id = i.credited_invoice_id and o.kind = 'situation')))
      )
    );
  end if;
  select coalesce(sum((v ->> 'baseHtCents')::bigint), 0), coalesce(sum((v ->> 'tvaCents')::bigint), 0)
  into v_ht, v_tva
  from jsonb_array_elements(v_vat) v;
  -- Le montant facturé est celui encaissé ; sinon, pas de facture (le paiement reste enregistré,
  -- l'écart est signalé dans les journaux de la base pour l'équipe).
  if v_ht + v_tva - (case when p.kind = 'solde' then app.balance_retention_cents(q.id, v_ht + v_tva) else 0 end)
      <> p.amount_cents then
    raise warning 'Facture non émise : montant incohérent avec le paiement %', p.id;
    return null;
  end if;

  insert into public.invoice_number_counters as k (artisan_id, year, last_number)
  values (p.artisan_id, v_year, 1)
  on conflict (artisan_id, year) do update set last_number = k.last_number + 1
  returning k.last_number into v_number;
  v_numero := format('FAC-%s-%s', v_year, lpad(v_number::text, 4, '0'));

  v_id := gen_random_uuid();
  insert into public.invoices (id, payment_id, amendment_id, quote_id, chantier_id, artisan_id, kind, numero, issued_on,
    total_ht_cents, total_tva_cents, total_ttc_cents, vat_breakdown, document)
  values (v_id, p.id, p.amendment_id, q.id, p.chantier_id, p.artisan_id, p.kind::text::public.invoice_kind, v_numero, v_today,
    v_ht, v_tva, v_ht + v_tva,
    v_vat, jsonb_build_object(
      'invoice', jsonb_build_object(
        'id', v_id,
        'artisan_id', p.artisan_id,
        'numero', v_numero,
        'kind', p.kind,
        'issued_on', v_today,
        'paid_on', (p.paid_at at time zone 'Europe/Paris')::date,
        'total_ht_cents', v_ht,
        'total_tva_cents', v_tva,
        'total_ttc_cents', v_ht + v_tva,
        'vat_breakdown', v_vat
      ),
      'quote', jsonb_build_object(
        'numero', q.numero,
        'total_ttc_cents', q.total_ttc_cents,
        'deposit_percent', (
          select (t ->> 'percent')::integer from jsonb_array_elements(q.payment_schedule) t
          where t ->> 'trigger' = 'signature' limit 1
        ),
        -- Part de l'échéancier réglée par ce paiement (acompte ou démarrage).
        'tranche_percent', (
          select (t ->> 'percent')::integer from jsonb_array_elements(q.payment_schedule) t
          where t ->> 'trigger' = v_trigger limit 1
        )
      ),
      -- Émetteur, client et chantier figés à l'envoi du devis signé.
      'issuer', q.document -> 'issuer',
      'client', q.document -> 'client',
      'chantier', q.document -> 'chantier'
    ) || v_extra);
  return v_id;
end;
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
  -- Devis repris d'un autre logiciel (F-519) : déjà signé ailleurs, personne n'est prévenu.
  if coalesce((new.details ->> 'reprise')::boolean, false)
    and exists (select 1 from public.chantiers x where x.id = new.chantier_id and x.import_id is not null) then
    return new;
  end if;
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
        'project_id', new.details ->> 'project_id',
        'nouvelle_selection', (new.details ->> 'nouvelle_selection')::boolean,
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
  elsif new.event = 'avenant_envoye' then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(c.particulier_id, 'avenant_recu'::public.notification_type,
      app.amendment_notification_data((new.details ->> 'amendment_id')::uuid)
        || jsonb_build_object('artisan', app.artisan_display_name(c.artisan_id)));
    if c.client_id is not null then
      perform app.enqueue_client_amendment_email((new.details ->> 'amendment_id')::uuid, 'avenant');
    end if;
  elsif new.event = 'avenant_signe' then
    select * into c from public.chantiers where id = new.chantier_id;
    perform app.notify(a.user_id, 'avenant_signe'::public.notification_type,
      app.amendment_notification_data((new.details ->> 'amendment_id')::uuid)
        || jsonb_build_object('client', coalesce(cp.first_name, app.client_display_name(c.client_id))))
    from public.artisans a
    left join public.profiles cp on cp.user_id = c.particulier_id
    where a.id = c.artisan_id;
    if c.client_id is not null then
      perform app.enqueue_client_amendment_email((new.details ->> 'amendment_id')::uuid, 'avenant_signe');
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

create or replace function app.referral_suggestion_on_signature()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Un devis repris d'un autre logiciel (F-519) n'est pas un premier chantier signé ici.
  if new.import_id is not null then
    return null;
  end if;
  if not exists (
    select 1 from public.quotes q
    where q.artisan_id = new.artisan_id and q.signed_at is not null and q.import_id is null
      and q.id <> new.id
  ) then
    perform app.suggest_referral(new.artisan_id, 'premier_chantier');
  end if;
  return null;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Ajouter
-- ---------------------------------------------------------------------------
create function app.open_import_file(p_file_id uuid, p_kind text) returns public.data_import_files
language plpgsql security definer set search_path = '' as $$
declare
  f public.data_import_files;
begin
  select x.* into f from public.data_import_files x
  join public.data_imports i on i.id = x.import_id
  where x.id = p_file_id and x.artisan_id = app.library_artisan() and x.kind = p_kind
    and i.status = 'en_cours'
  for update of x;
  if not found then
    raise exception 'Fichier introuvable' using errcode = '42501';
  end if;
  return f;
end;
$$;
create function app.count_import(p_import_id uuid, p_key text, p_add integer) returns void
language sql security definer set search_path = '' as $$
  update public.data_imports
  set counts = counts || jsonb_build_object(p_key, coalesce((counts ->> p_key)::integer, 0) + p_add)
  where id = p_import_id and p_add > 0
$$;
revoke execute on function app.open_import_file(uuid, text), app.count_import(uuid, text, integer)
  from public, anon, authenticated;

-- p_rows : [{line, clientId?, kind, firstName, lastName, companyName, siren, email, phone, adresse,
-- codePostal, ville, notes}], lus par packages/core. Avec clientId : la fiche est complétée, rien
-- n'est écrasé. p_done : plus rien à compléter dans ce fichier.
create function public.artisan_import_clients(p_file_id uuid, p_rows jsonb, p_done boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.data_import_files := app.open_import_file(p_file_id, 'clients');
  v_added integer;
  v_completed integer := 0;
  v_set jsonb;
  r record;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'Fichier trop long (5 000 lignes au plus).' using errcode = '22023';
  end if;
  insert into public.clients (artisan_id, import_id, kind, first_name, last_name, company_name, siren,
    email, phone, adresse, code_postal, ville_nom, notes)
  select f.artisan_id, f.import_id, x.r ->> 'kind', nullif(btrim(x.r ->> 'firstName'), ''),
    nullif(btrim(x.r ->> 'lastName'), ''), nullif(btrim(x.r ->> 'companyName'), ''),
    nullif(x.r ->> 'siren', ''), lower(nullif(btrim(x.r ->> 'email'), '')),
    nullif(btrim(x.r ->> 'phone'), ''), nullif(btrim(x.r ->> 'adresse'), ''),
    nullif(btrim(x.r ->> 'codePostal'), ''), nullif(btrim(x.r ->> 'ville'), ''),
    nullif(btrim(x.r ->> 'notes'), '')
  from jsonb_array_elements(p_rows) x (r)
  where x.r ->> 'clientId' is null and not ((x.r ->> 'line')::integer = any (f.done_lines));
  get diagnostics v_added = row_count;

  for r in
    select cl, x.r as src from jsonb_array_elements(p_rows) x (r)
    join public.clients cl on cl.id = (x.r ->> 'clientId')::uuid and cl.artisan_id = f.artisan_id
    where not ((x.r ->> 'line')::integer = any (f.done_lines))
  loop
    -- Seulement les cases vides de la fiche.
    v_set := jsonb_strip_nulls(jsonb_build_object(
      'email', case when (r.cl).email is null then lower(nullif(btrim(r.src ->> 'email'), '')) end,
      'phone', case when (r.cl).phone is null then nullif(btrim(r.src ->> 'phone'), '') end,
      'adresse', case when (r.cl).adresse is null then nullif(btrim(r.src ->> 'adresse'), '') end,
      'code_postal', case when (r.cl).code_postal is null then nullif(btrim(r.src ->> 'codePostal'), '') end,
      'ville_nom', case when (r.cl).ville_nom is null then nullif(btrim(r.src ->> 'ville'), '') end,
      'notes', case when (r.cl).notes is null then nullif(btrim(r.src ->> 'notes'), '') end,
      'siren', case when (r.cl).kind = 'pro' and (r.cl).siren is null then nullif(r.src ->> 'siren', '') end));
    continue when v_set = '{}'::jsonb;
    update public.clients c set email = coalesce(c.email, v_set ->> 'email'),
      phone = coalesce(c.phone, v_set ->> 'phone'), adresse = coalesce(c.adresse, v_set ->> 'adresse'),
      code_postal = coalesce(c.code_postal, v_set ->> 'code_postal'),
      ville_nom = coalesce(c.ville_nom, v_set ->> 'ville_nom'), notes = coalesce(c.notes, v_set ->> 'notes'),
      siren = coalesce(c.siren, v_set ->> 'siren')
    where c.id = (r.cl).id;
    update public.data_imports set replaced = replaced
      || jsonb_build_array(jsonb_build_object('t', 'clients', 'id', (r.cl).id, 'set', v_set))
    where id = f.import_id;
    v_completed := v_completed + 1;
  end loop;

  perform app.count_import(f.import_id, 'clients', v_added);
  perform app.count_import(f.import_id, 'completes', v_completed);
  update public.data_import_files set status = case when p_done then 'repris' else status end,
    done_lines = (select coalesce(array_agg(distinct l), '{}') from (
      select unnest(f.done_lines) as l union select (x.r ->> 'line')::integer from jsonb_array_elements(p_rows) x (r)) s)
  where id = f.id;
  return jsonb_build_object('added', v_added, 'completed', v_completed);
exception
  when check_violation or invalid_text_representation then
    raise exception 'Une fiche client est incomplète ou invalide.' using errcode = '22023';
end;
$$;

-- Les prix d'un fichier : même règle que l'import du catalogue (F-148), rattachée à la reprise.
create function public.artisan_import_prices(p_file_id uuid, p_kind text, p_rows jsonb, p_update boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.data_import_files := app.open_import_file(p_file_id, 'prix');
  v_old jsonb := '[]';
  v_result jsonb;
begin
  if f.status = 'repris' then
    return jsonb_build_object('added', 0, 'updated', 0);
  end if;
  if p_update and jsonb_typeof(p_rows) = 'array' then
    if p_kind = 'ouvrages' then
      select coalesce(jsonb_agg(jsonb_build_object('t', 'works', 'id', w.id, 'old', w.manual_price_cents,
        'new', x.price)), '[]') into v_old
      from public.artisan_works w
      join (select distinct on (1, 2) lower(btrim(r ->> 'designation')) as d, r ->> 'unit' as u,
          (r ->> 'priceCents')::integer as price
        from jsonb_array_elements(p_rows) with ordinality as e (r, ord) order by 1, 2, ord desc) x
        on lower(w.designation) = x.d and w.unit::text = x.u
      where w.artisan_id = f.artisan_id and w.manual_price_cents is distinct from x.price;
    else
      select coalesce(jsonb_agg(jsonb_build_object('t', 'supplies', 'id', s.id,
        'old', s.purchase_price_cents, 'new', x.price)), '[]') into v_old
      from public.artisan_supplies s
      join (select distinct on (1, 2) lower(btrim(r ->> 'designation')) as d, r ->> 'unit' as u,
          (r ->> 'priceCents')::integer as price
        from jsonb_array_elements(p_rows) with ordinality as e (r, ord) order by 1, 2, ord desc) x
        on lower(s.designation) = x.d and s.unit::text = x.u
      where s.artisan_id = f.artisan_id and s.purchase_price_cents is distinct from x.price;
    end if;
  end if;
  v_result := public.artisan_import_library(p_kind, p_rows, p_update);
  -- Ceux que cet appel vient d'ajouter. Leur prix calculé est posé tout de suite : le calcul qui suit ne
  -- les touche plus, et « Annuler » ne les croit pas modifiés par l'artisan.
  update public.artisan_works
  set import_id = f.import_id, price_cents = coalesce(manual_price_cents, price_cents)
  where artisan_id = f.artisan_id and source = 'import' and import_id is null and created_at = now();
  update public.artisan_supplies set import_id = f.import_id
  where p_kind = 'fournitures' and artisan_id = f.artisan_id and import_id is null and created_at = now();
  update public.data_imports set replaced = replaced || v_old where id = f.import_id;
  perform app.count_import(f.import_id, 'prix', (v_result ->> 'added')::integer);
  perform app.count_import(f.import_id, 'prix_maj', (v_result ->> 'updated')::integer);
  update public.data_import_files set status = 'repris' where id = f.id;
  return v_result;
end;
$$;

-- p_rows : [{fileId, kind, numero, issuedOn, clientName, title, totalCents, clientId}]. Une facture
-- déjà rangée (même numéro) n'est pas rangée deux fois.
create function public.artisan_archive_invoices(p_import_id uuid, p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.library_artisan();
  v_added integer;
begin
  perform 1 from public.data_imports where id = p_import_id and artisan_id = v_artisan and status = 'en_cours'
  for update;
  if not found then
    raise exception 'Reprise introuvable' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception 'Trop de factures à la fois.' using errcode = '22023';
  end if;
  insert into public.archived_invoices (artisan_id, import_id, client_id, kind, numero, issued_on,
    client_name, title, total_ttc_cents, path)
  select v_artisan, p_import_id, cl.id, x.r ->> 'kind', nullif(btrim(x.r ->> 'numero'), ''),
    (x.r ->> 'issuedOn')::date, nullif(btrim(x.r ->> 'clientName'), ''),
    nullif(btrim(x.r ->> 'title'), ''), (x.r ->> 'totalCents')::bigint, f.path
  from jsonb_array_elements(p_rows) x (r)
  join public.data_import_files f on f.id = (x.r ->> 'fileId')::uuid and f.import_id = p_import_id
    and f.kind = 'factures' and f.status = 'lu'
  left join public.clients cl on cl.id = (x.r ->> 'clientId')::uuid and cl.artisan_id = v_artisan
  on conflict do nothing;
  get diagnostics v_added = row_count;
  perform app.count_import(p_import_id, 'factures', v_added);
  update public.data_import_files set status = 'repris'
  where import_id = p_import_id and kind = 'factures' and status = 'lu'
    and id in (select (x.r ->> 'fileId')::uuid from jsonb_array_elements(p_rows) x (r));
  return jsonb_build_object('added', v_added);
exception
  when check_violation or invalid_text_representation then
    raise exception 'Une facture n''a pas pu être rangée.' using errcode = '22023';
end;
$$;

-- p_quote : {state: attente|signe, numero, issuedOn, signedOn, title, clientId | client, siren, site,
-- lines (artisan_save_quote_draft), discountCents, depositCents, depositRef}. En attente : un
-- brouillon à renvoyer. Signé : le chantier s'ouvre, l'original (déposé par la fonction data-import
-- dans « quote-signatures ») tient lieu de devis signé. Personne n'est prévenu.
create function public.artisan_import_quote(p_file_id uuid, p_quote jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.data_import_files := app.open_import_file(p_file_id, 'devis');
  v_signed boolean := p_quote ->> 'state' = 'signe';
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_issued date := least(coalesce((p_quote ->> 'issuedOn')::date, v_today), v_today);
  v_signed_on date := least(greatest(coalesce((p_quote ->> 'signedOn')::date, v_issued), v_issued), v_today);
  v_deposit bigint := greatest(coalesce((p_quote ->> 'depositCents')::bigint, 0), 0);
  v_numero text := coalesce(nullif(btrim(p_quote ->> 'numero'), ''), 'R-' || upper(left(p_file_id::text, 8)));
  v_path text := format('reprises/%s/%s.pdf', f.artisan_id, f.id);
  v_client uuid := (p_quote ->> 'clientId')::uuid;
  c jsonb := p_quote -> 'client';
  cl public.clients;
  v_chantier uuid;
  v_quote uuid;
  q public.quotes;
  v_schedule jsonb;
  v_doc jsonb;
  v_percent integer;
  v_event text;
begin
  if f.status = 'repris' then
    return jsonb_build_object('chantier_id', f.chantier_id);
  end if;
  if coalesce(p_quote ->> 'state', '') not in ('attente', 'signe') then
    raise exception 'Devis invalide' using errcode = '22023';
  end if;
  if v_client is null then
    insert into public.clients (artisan_id, import_id, kind, first_name, last_name, company_name, siren,
      email, phone, adresse, code_postal, ville_nom)
    values (f.artisan_id, f.import_id, c ->> 'kind', nullif(btrim(c ->> 'firstName'), ''),
      nullif(btrim(c ->> 'lastName'), ''), nullif(btrim(c ->> 'companyName'), ''), nullif(c ->> 'siren', ''),
      lower(nullif(btrim(c ->> 'email'), '')), nullif(btrim(c ->> 'phone'), ''),
      nullif(btrim(c ->> 'adresse'), ''), nullif(btrim(c ->> 'codePostal'), ''), nullif(btrim(c ->> 'ville'), ''))
    returning id into v_client;
    perform app.count_import(f.import_id, 'clients', 1);
  end if;
  update public.clients set archived_at = null,
    siren = coalesce(siren, case when kind = 'pro' then nullif(p_quote ->> 'siren', '') end)
  where id = v_client and artisan_id = f.artisan_id
    and (archived_at is not null or (kind = 'pro' and siren is null and nullif(p_quote ->> 'siren', '') is not null));
  select * into cl from public.clients where id = v_client and artisan_id = f.artisan_id;
  if not found then
    raise exception 'Client introuvable' using errcode = '42501';
  end if;

  insert into public.chantiers (origin, client_id, artisan_id, import_id, title, adresse, code_postal, ville_nom)
  values ('client', cl.id, f.artisan_id, f.import_id,
    left(coalesce(nullif(btrim(p_quote ->> 'title'), ''), 'Devis ' || v_numero), 300),
    coalesce(nullif(btrim(p_quote #>> '{site,adresse}'), ''), cl.adresse),
    coalesce(nullif(btrim(p_quote #>> '{site,codePostal}'), ''), cl.code_postal),
    coalesce(nullif(btrim(p_quote #>> '{site,ville}'), ''), cl.ville_nom))
  returning id into v_chantier;
  perform public.transition_chantier(v_chantier, 'chantier_client',
    jsonb_build_object('client_id', cl.id, 'reprise', true));
  v_quote := public.artisan_save_quote_draft(v_chantier, p_quote -> 'lines');
  update public.quotes set import_id = f.import_id,
    discount_amount_cents = nullif(greatest(coalesce((p_quote ->> 'discountCents')::bigint, 0), 0), 0)
  where id = v_quote;
  perform app.refresh_quote_totals(v_quote);

  if v_signed then
    if not exists (select 1 from storage.objects o where o.bucket_id = 'quote-signatures' and o.name = v_path) then
      raise exception 'Le devis signé d''origine manque.' using errcode = '22023';
    end if;
    -- La retenue de garantie des réglages ne s'ajoute pas à un devis déjà signé sans elle.
    update public.quotes set retention_mode = null, retention_percent = null where id = v_quote
    returning * into q;
    if q.total_ttc_cents <= 0 or v_deposit > q.total_ttc_cents then
      raise exception 'L''acompte dépasse le total du devis.' using errcode = '22023';
    end if;
    v_percent := round(v_deposit::numeric * 100 / q.total_ttc_cents)::integer;
    v_schedule := case when v_deposit > 0 then jsonb_build_array(jsonb_build_object(
        'percent', v_percent, 'trigger', 'signature', 'amount_cents', v_deposit)) else '[]'::jsonb end
      || jsonb_build_array(jsonb_build_object(
        'percent', 100 - v_percent, 'trigger', 'reception', 'amount_cents', q.total_ttc_cents - v_deposit));
    v_doc := app.quote_live_document(q.id);
    update public.quotes set
      status = 'signe',
      numero = v_numero,
      sent_at = (v_issued + time '12:00') at time zone 'Europe/Paris',
      signed_at = least((v_signed_on + time '12:00') at time zone 'Europe/Paris', now()),
      signed_pdf_path = v_path,
      payment_schedule = v_schedule,
      document = v_doc || jsonb_build_object(
        'quote', (v_doc -> 'quote') || jsonb_build_object('status', 'envoye', 'numero', v_numero, 'issued_on', v_issued),
        'terms', jsonb_build_object('valid_until', null, 'start_date', null, 'duration_days', null,
          'schedule', v_schedule))
    where id = q.id;
    if v_deposit > 0 then
      insert into public.payments (chantier_id, quote_id, artisan_id, kind, status, method, amount_cents,
        paid_at, reference, import_id, recorded_by)
      values (v_chantier, q.id, f.artisan_id, 'acompte', 'paye', 'virement', v_deposit,
        least((v_signed_on + time '12:00') at time zone 'Europe/Paris', now()),
        nullif(left(btrim(p_quote ->> 'depositRef'), 140), ''), f.import_id, (select auth.uid()));
    end if;
    foreach v_event in array array['devis_envoye', 'devis_signe', 'acompte_paye'] loop
      perform public.transition_chantier(v_chantier, v_event::public.chantier_event, jsonb_build_object(
        'quote_id', q.id, 'numero', v_numero, 'montant_ttc', q.total_ttc_cents, 'reprise', true,
        'sans_acompte', v_deposit = 0));
    end loop;
  end if;

  perform app.count_import(f.import_id, 'devis', 1);
  update public.data_import_files set status = 'repris', chantier_id = v_chantier where id = f.id;
  return jsonb_build_object('chantier_id', v_chantier);
exception
  when unique_violation then
    raise exception 'Le devis % est déjà repris.', v_numero using errcode = '22023';
  when check_violation or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'Ce devis n''a pas pu être repris : vérifiez ses lignes et son client.' using errcode = '22023';
end;
$$;

-- ---------------------------------------------------------------------------
-- Finir, ou annuler
-- ---------------------------------------------------------------------------
-- Plus rien à vérifier : la reprise se ferme et les tableurs s'effacent. Les devis et les factures
-- repris restent. p_force : l'artisan laisse ce qui n'est pas vérifié.
create function public.artisan_close_import(p_import_id uuid, p_force boolean default false)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.library_artisan();
begin
  perform 1 from public.data_imports where id = p_import_id and artisan_id = v_artisan and status = 'en_cours'
  for update;
  if not found then
    return false;
  end if;
  if not p_force and exists (select 1 from public.data_import_files
    where import_id = p_import_id and status <> 'repris' and coalesce(kind, '') <> 'autre') then
    return false;
  end if;
  delete from public.data_import_files
  where import_id = p_import_id and (status <> 'repris' or kind in ('clients', 'prix', 'factures'));
  update public.data_imports set status = 'terminee', finished_at = now() where id = p_import_id;
  return true;
end;
$$;

-- Retire ce que la reprise a ajouté et que personne n'a touché depuis. Rend ce qui reste.
create function public.artisan_cancel_import(p_import_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_artisan uuid := app.library_artisan();
  i public.data_imports;
  r jsonb;
  v_field text;
  v_kept jsonb;
begin
  select * into i from public.data_imports where id = p_import_id and artisan_id = v_artisan for update;
  if not found then
    raise exception 'Reprise introuvable' using errcode = '42501';
  end if;
  if i.status = 'annulee' then
    return '{}'::jsonb;
  end if;

  with gone as (
    delete from public.chantiers c
    where c.import_id = i.id and c.updated_at = c.created_at
      -- Seulement les événements écrits par la reprise elle-même.
      and not exists (select 1 from public.chantier_events e where e.chantier_id = c.id
        and not coalesce((e.details ->> 'reprise')::boolean, false))
      and not exists (select 1 from public.quotes q where q.chantier_id = c.id
        and (q.import_id is null or q.updated_at <> q.created_at))
      and not exists (select 1 from public.payments p where p.chantier_id = c.id and p.import_id is null)
      and not exists (select 1 from public.invoices v where v.chantier_id = c.id)
      and not exists (select 1 from public.quote_amendments a where a.chantier_id = c.id)
      and not exists (select 1 from public.quote_technical_notes n where n.chantier_id = c.id)
      and not exists (select 1 from public.appointments a where a.chantier_id = c.id)
      and not exists (select 1 from public.chantier_work_slots s where s.chantier_id = c.id)
      and not exists (select 1 from public.expenses e where e.chantier_id = c.id)
      and not exists (select 1 from public.messages m where m.chantier_id = c.id)
      and not exists (select 1 from public.chantier_notes n where n.chantier_id = c.id)
      and not exists (select 1 from public.artisan_notes n where n.chantier_id = c.id)
      and not exists (select 1 from public.chantier_assignments a where a.chantier_id = c.id)
      and not exists (select 1 from public.chantier_updates u where u.chantier_id = c.id)
      and not exists (select 1 from public.visit_photos v where v.chantier_id = c.id)
      and not exists (select 1 from public.team_instructions t where t.chantier_id = c.id)
      and not exists (select 1 from public.assistant_notes n where n.chantier_id = c.id)
      and not exists (select 1 from public.artisan_letters l where l.chantier_id = c.id)
      and not exists (select 1 from public.secretary_calls s where s.chantier_id = c.id)
    returning c.id
  )
  insert into public.assistant_trash (bucket, path)
  select 'quote-signatures', q.signed_pdf_path from public.quotes q
  where q.chantier_id in (select id from gone) and q.signed_pdf_path is not null;

  delete from public.archived_invoices where import_id = i.id;
  delete from public.clients c
  where c.import_id = i.id and c.updated_at = c.created_at
    and not exists (select 1 from public.chantiers h where h.client_id = c.id)
    and not exists (select 1 from public.invoices v where v.client_id = c.id)
    and not exists (select 1 from public.artisan_notes n where n.client_id = c.id)
    and not exists (select 1 from public.assistant_notes n where n.client_id = c.id)
    and not exists (select 1 from public.artisan_letters l where l.client_id = c.id)
    and not exists (select 1 from public.secretary_calls s where s.client_id = c.id);
  delete from public.artisan_works where import_id = i.id and updated_at = created_at;
  delete from public.artisan_supplies where import_id = i.id and updated_at = created_at;

  -- Fiches complétées et prix remplacés : remis comme avant, sauf s'ils ont rechangé.
  for r in select value from jsonb_array_elements(i.replaced) loop
    if r ->> 't' = 'works' then
      update public.artisan_works set manual_price_cents = (r ->> 'old')::integer
      where id = (r ->> 'id')::uuid and artisan_id = v_artisan and manual_price_cents = (r ->> 'new')::integer;
    elsif r ->> 't' = 'supplies' then
      update public.artisan_supplies set purchase_price_cents = (r ->> 'old')::integer
      where id = (r ->> 'id')::uuid and artisan_id = v_artisan and purchase_price_cents = (r ->> 'new')::integer;
    elsif r ->> 't' = 'clients' then
      for v_field in select jsonb_object_keys(r -> 'set') loop
        if v_field in ('email', 'phone', 'adresse', 'code_postal', 'ville_nom', 'notes') then
          execute format('update public.clients set %1$I = null where id = $1 and artisan_id = $2 and %1$I = $3', v_field)
          using (r ->> 'id')::uuid, v_artisan, r -> 'set' ->> v_field;
        end if;
      end loop;
    end if;
  end loop;

  delete from public.data_import_files where import_id = i.id;
  v_kept := jsonb_build_object(
    'clients', (select count(*) from public.clients where import_id = i.id),
    'prix', (select count(*) from public.artisan_works where import_id = i.id)
      + (select count(*) from public.artisan_supplies where import_id = i.id),
    'devis', (select count(*) from public.chantiers where import_id = i.id));
  update public.data_imports set status = 'annulee', finished_at = now(), answers = '{}', replaced = '[]'
  where id = i.id;
  return v_kept;
end;
$$;

-- Les factures d'avant MENAO, d'un seul coup : la recherche se fait à l'écran.
create function public.artisan_archived_invoices() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'numero', a.numero,
    'issued_on', a.issued_on, 'client_id', a.client_id, 'client_name', a.client_name, 'title', a.title,
    'total_ttc_cents', a.total_ttc_cents, 'path', a.path)
    order by a.issued_on desc nulls last, a.numero desc), '[]'::jsonb)
  from public.archived_invoices a
  where a.artisan_id = app.my_owned_artisan_id()
$$;

revoke execute on function public.artisan_import_clients(uuid, jsonb, boolean),
  public.artisan_import_prices(uuid, text, jsonb, boolean), public.artisan_archive_invoices(uuid, jsonb),
  public.artisan_import_quote(uuid, jsonb), public.artisan_close_import(uuid, boolean),
  public.artisan_cancel_import(uuid), public.artisan_archived_invoices() from public, anon;
grant execute on function public.artisan_import_clients(uuid, jsonb, boolean),
  public.artisan_import_prices(uuid, text, jsonb, boolean), public.artisan_archive_invoices(uuid, jsonb),
  public.artisan_import_quote(uuid, jsonb), public.artisan_close_import(uuid, boolean),
  public.artisan_cancel_import(uuid), public.artisan_archived_invoices() to authenticated;

-- Une reprise laissée en plan : ses fichiers s'effacent après trois mois sans y toucher.
create function app.forget_stale_imports() returns integer
language sql security definer set search_path = '' as $$
  with stale as (
    update public.data_imports i set status = 'terminee', finished_at = now()
    where i.status = 'en_cours' and i.updated_at < now() - interval '90 days'
      and not exists (select 1 from public.data_import_files f
        where f.import_id = i.id and f.updated_at >= now() - interval '90 days')
    returning i.id
  ), gone as (
    delete from public.data_import_files f using stale s
    where f.import_id = s.id and f.status <> 'repris' returning f.id
  )
  select count(*)::integer from stale
$$;
revoke execute on function app.forget_stale_imports() from public, anon, authenticated;
select cron.schedule('menao-reprises-oubliees', '50 3 * * *', 'select app.forget_stale_imports()');
