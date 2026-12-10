-- Décisions prises après le test de A à Z (F-270, lot 9, ADR 0466).
-- 1. Visite à venir quand le devis part avant elle : elle reste dans l'agenda. transition_chantier()
--    ne clôt plus que la visite déjà commencée ; les visites à venir closes par le lot 8a (F-268)
--    reviennent « planifiées ». L'artisan peut annuler lui-même une visite à venir
--    (artisan_cancel_visit) ; le client est prévenu (« rdv_annule »).
-- 2. Photos de la visite : prises par l'entreprise, visibles du client dans son suivi. Table
--    visit_photos (lecture par les parties et l'équipe, aucune écriture directe), fichiers privés
--    dans « chantier-photos/<chantier>/visite/ » (URL signées), record_visit_photo réservée au
--    service (process-upload).
-- 3. Métiers au féminin et métier principal : choix de l'artisan dans son profil
--    (set_artisan_trade_display). La fiche (app.artisan_profile_json) met le métier principal en
--    tête et dit si les intitulés sont au féminin ; artisans_feminine_trades sert les résultats.
--    Les intitulés féminins sont dans @menao/core (TRADE_FEMININE), pas dans la base.
-- 4. Chef d'équipe sans l'argent : devis, factures, paiements, relances, dépenses, bibliothèque
--    d'ouvrages et appels d'offres au patron seul (règles de lecture et fonctions), notifications
--    copiées au chef sans montant, récapitulatif du chef sans « à encaisser », journal du chantier
--    sans les événements chiffrés pour les membres de l'équipe.

-- ---------------------------------------------------------------------------
-- 1. La visite à venir reste dans l'agenda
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
  -- Le chantier quitte l'étape du rendez-vous vers le devis : la visite commencée est faite
  -- (F-268) ; une visite à venir reste dans l'agenda (F-270), l'artisan peut l'annuler.
  if v_from = 'rdv_planifie' and v_to not in ('annule', 'en_litige') then
    update public.appointments set status = 'effectue'
    where chantier_id = p_chantier_id and status = 'planifie' and starts_at <= now();
  end if;
  insert into public.chantier_events (chantier_id, event, from_status, to_status, actor_id, actor_role, details)
  values (p_chantier_id, p_event, v_from, v_to, auth.uid(), coalesce(app.jwt_role()::text, 'systeme'),
    coalesce(p_details, '{}'::jsonb));
  return v_to;
end;
$$;
revoke execute on function public.transition_chantier(uuid, public.chantier_event, jsonb) from public, anon, authenticated;
grant execute on function public.transition_chantier(uuid, public.chantier_event, jsonb) to service_role;

-- Visites à venir closes par le lot 8a : de nouveau planifiées (chantier toujours en cours).
update public.appointments a set status = 'planifie'
from public.chantiers c
where c.id = a.chantier_id
  and a.status = 'effectue'
  and a.starts_at > now()
  and c.status not in ('annule', 'en_litige')
  -- Une seule visite planifiée par chantier (index unique) : la plus récente.
  and not exists (
    select 1 from public.appointments b
    where b.chantier_id = a.chantier_id and b.id <> a.id
      and (b.status = 'planifie'
           or (b.status = 'effectue' and b.starts_at > now() and b.created_at > a.created_at))
  );

-- L'entreprise (patron ou chef d'équipe) annule une visite encore à venir sur un chantier dont le
-- devis est parti ; le client est prévenu. Avant le devis, la visite se déplace ou le chantier
-- s'annule depuis sa fiche, comme avant.
create function public.artisan_cancel_visit(p_chantier_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
  v_start timestamptz;
begin
  select * into c from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if c.status in ('rdv_planifie', 'annule') then
    raise exception 'Déplacez ou annulez ce rendez-vous depuis la fiche du chantier' using errcode = '22023';
  end if;
  select a.starts_at into v_start from public.appointments a
  where a.chantier_id = c.id and a.status = 'planifie' and a.starts_at > now()
  order by a.starts_at
  limit 1;
  if v_start is null then
    raise exception 'Aucune visite à venir sur ce chantier' using errcode = '22023';
  end if;
  update public.appointments set status = 'annule'
  where chantier_id = c.id and status = 'planifie' and starts_at > now();
  perform app.notify(c.particulier_id, 'rdv_annule', jsonb_build_object(
    'chantier_id', c.id,
    'titre', c.title,
    'artisan', app.artisan_display_name(c.artisan_id),
    'rendez_vous', v_start
  ));
end;
$$;
revoke execute on function public.artisan_cancel_visit(uuid) from public, anon;
grant execute on function public.artisan_cancel_visit(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Photos de la visite, visibles du client
-- ---------------------------------------------------------------------------
create table public.visit_photos (
  id uuid primary key default gen_random_uuid(),
  chantier_id uuid not null references public.chantiers (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  created_at timestamptz not null default clock_timestamp(),
  check (starts_with(storage_path, chantier_id::text || '/visite/'))
);
create index visit_photos_chantier_idx on public.visit_photos (chantier_id, created_at);
create index visit_photos_author_idx on public.visit_photos (author_id);
alter table public.visit_photos enable row level security;
-- Écriture par record_visit_photo (process-upload) seulement.
revoke all on public.visit_photos from anon, authenticated;
grant select on public.visit_photos to authenticated;

create policy "visit_photos : lecture par les parties ou l'équipe"
  on public.visit_photos for select to authenticated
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

-- Enregistre une photo déjà rangée par process-upload (service_role) : un membre de l'entreprise
-- qui voit le chantier, une fois la visite fixée et jusqu'au démarrage (le journal prend le
-- relais). 30 photos au plus. La fonction appelante retire le fichier en cas de refus.
create function public.record_visit_photo(p_chantier_id uuid, p_user_id uuid, p_storage_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chantiers;
begin
  select * into c from public.chantiers where id = p_chantier_id for update;
  if not found or not app.user_can_see_chantier(p_user_id, c.id, c.artisan_id) then
    return 'forbidden';
  end if;
  if c.status not in ('rdv_planifie', 'devis_envoye', 'devis_en_revision', 'devis_signe', 'acompte_paye')
     or not exists (
       select 1 from public.appointments a
       where a.chantier_id = c.id and a.status in ('planifie', 'effectue')
     ) then
    return 'locked';
  end if;
  if (select count(*) from public.visit_photos where chantier_id = p_chantier_id) >= 30 then
    return 'limit';
  end if;
  insert into public.visit_photos (chantier_id, author_id, storage_path)
  values (p_chantier_id, p_user_id, p_storage_path);
  return 'ok';
end;
$$;
revoke execute on function public.record_visit_photo(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_visit_photo(uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Métiers au féminin et métier principal
-- ---------------------------------------------------------------------------
alter table public.artisans
  add column metier_feminin boolean not null default false,
  add column metier_principal text references public.trades (code);

-- Réglage du titulaire de la fiche : intitulés au féminin, métier principal (vide : le premier).
create function public.set_artisan_trade_display(p_feminine boolean, p_main_trade text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_main text := nullif(btrim(p_main_trade), '');
begin
  if v_artisan is null then
    raise exception 'Réservé au titulaire de la fiche' using errcode = '42501';
  end if;
  if v_main is not null and not exists (
    select 1 from public.artisan_trades t where t.artisan_id = v_artisan and t.trade_code = v_main
  ) then
    raise exception 'Choisissez un de vos métiers' using errcode = '22023';
  end if;
  update public.artisans
  set metier_feminin = coalesce(p_feminine, false), metier_principal = v_main
  where id = v_artisan;
end;
$$;
revoke execute on function public.set_artisan_trade_display(boolean, text) from public, anon;
grant execute on function public.set_artisan_trade_display(boolean, text) to authenticated;

-- Fiche : métier principal en tête (ses métiers, puis l'ordre habituel) et choix du féminin ; le
-- métier affiché d'un partenaire est aussi son métier principal. Redéfinie depuis sa version en
-- vigueur (F-266) ; rien d'autre ne change.
do $$
declare
  v_def text := pg_catalog.pg_get_functiondef('app.artisan_profile_json(uuid)'::regprocedure);
  v_new text := v_def;
begin
  v_new := pg_catalog.replace(v_new,
    'jsonb_build_object(''code'', t.code, ''label'', t.label) order by t.sort_order)',
    'jsonb_build_object(''code'', t.code, ''label'', t.label) order by coalesce(t.code = a.metier_principal, false) desc, t.sort_order)');
  v_new := pg_catalog.replace(v_new,
    '''experience_years'', a.experience_years,',
    '''experience_years'', a.experience_years,' || chr(10) || '    ''feminine'', a.metier_feminin,');
  v_new := pg_catalog.replace(v_new,
    'where at.artisan_id = fa.id order by t.sort_order limit 1) as trade',
    'where at.artisan_id = fa.id order by coalesce(t.code = fa.metier_principal, false) desc, t.sort_order limit 1) as trade');
  if pg_catalog.strpos(v_new, 'a.metier_principal, false) desc') = 0
     or pg_catalog.strpos(v_new, '''feminine'', a.metier_feminin') = 0
     or pg_catalog.strpos(v_new, 'fa.metier_principal, false) desc') = 0 then
    raise exception 'artisan_profile_json : ligne de repère introuvable';
  end if;
  execute v_new;
end;
$$;

-- Résultats de recherche : parmi ces artisans, ceux qui affichent leurs métiers au féminin.
create function public.artisans_feminine_trades(p_artisan_ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id from public.artisans a
  where a.id = any (p_artisan_ids[1:200]) and a.metier_feminin and a.status = 'valide'
$$;
revoke execute on function public.artisans_feminine_trades(uuid[]) from public;
grant execute on function public.artisans_feminine_trades(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. L'argent au patron seul
-- ---------------------------------------------------------------------------
-- Règles de lecture et d'écriture des tables d'argent : l'aide de l'encadrement (patron et chef)
-- devient celle du titulaire. Chaque table citée doit en avoir au moins une.
do $$
declare
  v_tables constant text[] := array[
    'quotes', 'invoices', 'payments', 'payment_reminders', 'payment_reminder_settings', 'expenses',
    'expense_lines', 'quote_dictations', 'voice_quote_drafts', 'quote_line_costs',
    'artisan_pricing_settings', 'artisan_supplies', 'artisan_works', 'artisan_work_components',
    'library_invoice_reviews', 'library_price_raises', 'artisan_draft_lines', 'quote_auto_drafts',
    'tenders', 'tender_lines', 'tender_rooms', 'tender_works', 'tender_chat_messages',
    'tender_plan_readings'
  ];
  v_buckets constant text[] := array['expense-documents', 'tender-files', 'library-imports'];
  v_missing text;
  v_sql text;
  r record;
begin
  select pg_catalog.string_agg(t, ', ') into v_missing
  from pg_catalog.unnest(v_tables) t
  where not exists (
    select 1 from pg_catalog.pg_policies p
    where p.schemaname = 'public' and p.tablename = t
      and (coalesce(p.qual, '') like '%app.my_manager_artisan_id()%'
           or coalesce(p.with_check, '') like '%app.my_manager_artisan_id()%')
  );
  if v_missing is not null then
    raise exception 'Tables sans règle de l''encadrement : %', v_missing;
  end if;
  for r in
    select p.schemaname, p.tablename, p.policyname, p.qual, p.with_check
    from pg_catalog.pg_policies p
    where ((p.schemaname = 'public' and p.tablename = any (v_tables))
        or (p.schemaname = 'storage' and p.tablename = 'objects'
            and pg_catalog.split_part(p.policyname, ' :', 1) = any (v_buckets)))
      and (coalesce(p.qual, '') like '%app.my_manager_artisan_id()%'
           or coalesce(p.with_check, '') like '%app.my_manager_artisan_id()%')
  loop
    v_sql := pg_catalog.format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if r.qual is not null then
      v_sql := v_sql || ' using (' || pg_catalog.replace(r.qual, 'app.my_manager_artisan_id()',
        'app.my_owned_artisan_id()') || ')';
    end if;
    if r.with_check is not null then
      v_sql := v_sql || ' with check (' || pg_catalog.replace(r.with_check, 'app.my_manager_artisan_id()',
        'app.my_owned_artisan_id()') || ')';
    end if;
    execute v_sql;
  end loop;
  if exists (
    select 1 from pg_catalog.pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and pg_catalog.split_part(p.policyname, ' :', 1) = any (v_buckets)
      and (coalesce(p.qual, '') like '%app.my_manager_artisan_id()%'
           or coalesce(p.with_check, '') like '%app.my_manager_artisan_id()%')
  ) or not exists (
    select 1 from pg_catalog.pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and pg_catalog.split_part(p.policyname, ' :', 1) = any (v_buckets)
      and coalesce(p.qual, '') || coalesce(p.with_check, '') like '%app.my_owned_artisan_id()%'
  ) then
    raise exception 'Fichiers d''argent : règles non remplacées';
  end if;
end;
$$;

-- Journal du chantier : les événements chiffrés (paiements, devis) restent au patron, au client et
-- à l'équipe MENAO ; le chef et l'ouvrier attribué voient les autres.
alter policy "chantier_events : lecture par les parties ou l'équipe" on public.chantier_events
  using ((( SELECT app.is_staff() AS is_staff) OR (EXISTS ( SELECT 1 FROM public.chantiers c
    WHERE ((c.id = chantier_events.chantier_id) AND ((c.particulier_id = ( SELECT auth.uid() AS uid))
      OR ((c.artisan_id = (select app.my_artisan_id())) AND app.can_see_chantier(c.id, c.artisan_id)
        AND ((c.artisan_id = (select app.my_owned_artisan_id()))
             OR NOT (chantier_events.details ?| array['montant', 'montant_ttc'])))))))));

-- Fonctions : redéfinies depuis leur définition en vigueur (pg_get_functiondef), avec la seule aide
-- d'accès remplacée (même méthode que l'ADR 0241). Chaque nom doit être trouvé et changé.
create function app.redefine_money_functions(
  p_names text[], p_schema text, p_pattern text, p_replacement text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
  v_fn record;
  v_def text;
  v_new text;
  v_done int;
begin
  foreach v_name in array p_names loop
    v_done := 0;
    for v_fn in
      select p.oid from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = p_schema and p.proname = v_name
    loop
      v_def := pg_catalog.pg_get_functiondef(v_fn.oid);
      v_new := pg_catalog.regexp_replace(v_def, p_pattern, p_replacement, 'g');
      if v_new <> v_def then
        execute v_new;
        v_done := v_done + 1;
      end if;
    end loop;
    if v_done = 0 then
      raise exception 'Fonction %.% : aide d''accès introuvable', p_schema, v_name;
    end if;
  end loop;
end;
$$;
revoke execute on function app.redefine_money_functions(text[], text, text, text)
  from public, anon, authenticated;

-- Devis, factures, paiements, relances, dictée, échéancier, prix, appels d'offres.
select app.redefine_money_functions(array[
    'artisan_delete_dictation', 'artisan_delete_tender', 'artisan_previous_lines',
    'artisan_price_history', 'artisan_quotes', 'artisan_renew_quote', 'artisan_save_dictation',
    'artisan_save_quote_draft', 'artisan_send_payment_reminder',
    'artisan_send_quote', 'invoice_document', 'my_money_overview',
    'quote_document', 'set_payment_defaults', 'set_payment_reminders_auto',
    'settle_voice_quote_drafts', 'tender_document'
  ], 'public', 'app\.my_manager_artisan_id\(\)', 'app.my_owned_artisan_id()');
-- Bibliothèque d'ouvrages (coûts et prix des devis) et appels d'offres : leurs aides communes.
select app.redefine_money_functions(array['library_artisan', 'tender_artisan'], 'app',
  'app\.my_manager_artisan_id\(\)', 'app.my_owned_artisan_id()');
select app.redefine_money_functions(array['library_artisan', 'tender_artisan'], 'app',
  'à l''''entreprise \(patron ou chef d''''équipe\)', 'au patron de l''''entreprise');
-- Dépenses (le patron, fiche validée, suspendue ou radiée, comme l'export comptable).
select app.redefine_money_functions(array[
    'artisan_delete_expense', 'artisan_save_expense', 'artisan_set_expense_paid'
  ], 'public', 'app\.my_manager_pro_artisan_id\(\)', 'app.my_pro_artisan_id()');

-- Notifications copiées à l'équipe : sans montant (le chef garde « devis signé », « acompte payé »…
-- pour organiser le chantier).
select app.redefine_money_functions(array['share_notification_with_team'], 'app',
  'values \(m\.user_id, new\.type, new\.channel, new\.data, new\.send_after\)',
  'values (m.user_id, new.type, new.channel,' || chr(10)
    || '        new.data - array[''montant'', ''montant_ttc'', ''montant_centimes''], new.send_after)');

-- Récapitulatif du soir et du dimanche : rien « à encaisser » pour le chef d'équipe.
select app.redefine_money_functions(array['enqueue_recaps'], 'app',
  'v_pending := app\.recap_pending\(r\.artisan_id, p_now\);',
  'v_pending := app.recap_pending(r.artisan_id, p_now);' || chr(10)
    || '    -- Chef d''équipe : l''argent reste au patron (ADR 0466).' || chr(10)
    || '    if not exists (select 1 from public.artisans a2 where a2.id = r.artisan_id and a2.user_id = r.user_id) then' || chr(10)
    || '      v_pending := v_pending || jsonb_build_object(''a_encaisser'', 0, ''a_encaisser_cents'', 0);' || chr(10)
    || '    end if;');

drop function app.redefine_money_functions(text[], text, text, text);
