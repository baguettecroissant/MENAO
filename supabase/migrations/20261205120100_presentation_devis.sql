-- Présentation du devis (F-236, ADR 0434, maquette du lot 95 validée le 05/12/2026) :
-- - réglages de l'entreprise : TVA proposée, validité des devis, note en bas des devis ;
-- - la note est écrite dans le document du devis (aperçu, puis figée à l'envoi) ;
-- - la validité se choisit à l'envoi (sinon celle des réglages) ;
-- - un devis expiré se reprend en nouvelle version (« Renvoyer avec une nouvelle date »,
--   « Revoir le devis ») : le chantier repasse « devis en révision », comme pour une modification
--   demandée, et l'envoi suit le parcours habituel (numéro -v2, ancienne version remplacée).
-- TODO(legal) : faire relire ce que la note peut contenir (elle ne remplace aucune mention
-- obligatoire) et la mention du taux réduit de TVA, inchangée.

-- ---------------------------------------------------------------------------
-- Réglages de l'entreprise
-- ---------------------------------------------------------------------------
alter table public.artisan_pricing_settings
  -- Taux de départ des nouveaux devis et du brouillon automatique (aucun : comportement d'avant).
  add column default_vat_bp integer check (default_vat_bp is null or default_vat_bp in (550, 1000, 2000)),
  -- QUOTE_VALIDITY_CHOICES (packages/core).
  add column validity_days smallint not null default 30 check (validity_days in (15, 30, 60, 90)),
  add column quote_note text check (quote_note is null or char_length(btrim(quote_note)) between 1 and 500);

-- « Présentation du devis » (patron ou chef d'équipe). Note vide : aucune note.
create function public.artisan_set_quote_presentation(
  p_default_vat_bp integer,
  p_validity_days integer,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.library_artisan();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_default_vat_bp is not null and p_default_vat_bp not in (550, 1000, 2000) then
    raise exception 'Taux de TVA invalide.' using errcode = '22023';
  end if;
  if p_validity_days is null or p_validity_days not in (15, 30, 60, 90) then
    raise exception 'Durée de validité invalide.' using errcode = '22023';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'La note fait 500 caractères au plus.' using errcode = '22023';
  end if;
  insert into public.artisan_pricing_settings (artisan_id, default_vat_bp, validity_days, quote_note)
  values (v_artisan, p_default_vat_bp, p_validity_days, v_note)
  on conflict (artisan_id) do update set
    default_vat_bp = excluded.default_vat_bp,
    validity_days = excluded.validity_days,
    quote_note = excluded.quote_note;
end;
$$;
revoke execute on function public.artisan_set_quote_presentation(integer, integer, text) from public, anon;
grant execute on function public.artisan_set_quote_presentation(integer, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Document du devis (la note) et envoi (la validité) : complétés en place, jamais recopiés
-- ---------------------------------------------------------------------------
do $do$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  -- Note en bas des devis : réglage de l'entreprise, dans l'aperçu puis figée à l'envoi ;
  -- validité des réglages, pour l'aperçu.
  v_def := pg_catalog.pg_get_functiondef('app.quote_live_document(uuid)'::regprocedure);
  v_old := '''terms'', null';
  if pg_catalog.strpos(v_def, v_old) = 0 then
    raise exception 'quote_live_document : modalités introuvables';
  end if;
  execute pg_catalog.replace(v_def, v_old,
    '''note'', (select s.quote_note from public.artisan_pricing_settings s where s.artisan_id = q.artisan_id),
    -- Validité des réglages : « Validité : N jours à compter de l''envoi » dans l''aperçu.
    ''validity_days'', coalesce((select s.validity_days from public.artisan_pricing_settings s
      where s.artisan_id = q.artisan_id), 30),
    ' || v_old);

  -- Validité choisie à l'envoi (nouveau paramètre p_valid_until), sinon celle des réglages.
  v_def := pg_catalog.pg_get_functiondef(
    'public.artisan_send_quote(uuid, integer, date, integer, boolean, integer)'::regprocedure);
  v_old := 'p_start_percent integer DEFAULT 0)';
  if pg_catalog.strpos(v_def, v_old) = 0 then
    raise exception 'artisan_send_quote : paramètres introuvables';
  end if;
  v_def := pg_catalog.replace(v_def, v_old, 'p_start_percent integer DEFAULT 0, p_valid_until date DEFAULT NULL::date)');
  v_old := '
  -- QUOTE_VALIDITY_DAYS (packages/core).
  v_valid_until date := (now() at time zone ''Europe/Paris'')::date + 30;';
  if pg_catalog.strpos(v_def, v_old) = 0 then
    raise exception 'artisan_send_quote : validité introuvable';
  end if;
  v_def := pg_catalog.replace(v_def, v_old, '
  v_valid_until date;');
  v_old := 'raise exception ''La durée estimée doit être comprise entre 1 et 365 jours'' using errcode = ''22023'';
  end if;';
  if pg_catalog.strpos(v_def, v_old) = 0 then
    raise exception 'artisan_send_quote : contrôle de la durée introuvable';
  end if;
  v_new := v_old || '
  -- Validité (F-236) : celle choisie à l''envoi, sinon celle des réglages (QUOTE_VALIDITY_MAX_DAYS).
  v_valid_until := coalesce(p_valid_until, v_today + coalesce((
    select s.validity_days from public.artisan_pricing_settings s where s.artisan_id = q.artisan_id
  ), 30));
  if v_valid_until <= v_today or v_valid_until > v_today + 180 then
    raise exception ''Choisissez une date de validité à venir, dans les 6 mois'' using errcode = ''22023'';
  end if;';
  v_def := pg_catalog.replace(v_def, v_old, v_new);
  drop function public.artisan_send_quote(uuid, integer, date, integer, boolean, integer);
  execute v_def;
end;
$do$;
revoke execute on function public.artisan_send_quote(uuid, integer, date, integer, boolean, integer, date)
  from public, anon;
grant execute on function public.artisan_send_quote(uuid, integer, date, integer, boolean, integer, date)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Devis expiré : reprise en nouvelle version
-- ---------------------------------------------------------------------------
insert into public.chantier_transitions (from_status, event, to_status)
values ('devis_envoye', 'renouvellement_devis', 'devis_en_revision');

-- Nouvelle version en brouillon d'un devis envoyé dont la validité est passée, avec les mêmes
-- lignes ; l'artisan l'envoie (ou la modifie d'abord) par le parcours habituel. Renvoie le
-- brouillon. Appelée deux fois, elle renvoie le même brouillon.
create function public.artisan_renew_quote(p_quote_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.quotes;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_draft uuid;
begin
  select * into q from public.quotes
  where id = p_quote_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  if (select status from public.artisans where id = q.artisan_id) <> 'valide' then
    raise exception 'Votre compte n''est pas actif : l''envoi de devis est indisponible' using errcode = '42501';
  end if;
  select d.id into v_draft from public.quotes d
  where d.supersedes_id = q.id and d.status = 'brouillon';
  if v_draft is not null then
    return v_draft;
  end if;
  if q.status <> 'envoye'
     or (select status from public.chantiers where id = q.chantier_id) <> 'devis_envoye' then
    raise exception 'Ce devis ne peut pas être renvoyé' using errcode = '22023';
  end if;
  if q.valid_until >= v_today then
    raise exception 'Ce devis est encore valable' using errcode = '22023';
  end if;
  if q.version >= 99 then
    raise exception 'Nombre maximal de versions atteint' using errcode = '22023';
  end if;

  insert into public.quotes (chantier_id, artisan_id, version, supersedes_id)
  values (q.chantier_id, q.artisan_id, q.version + 1, q.id)
  returning id into v_draft;
  insert into public.quote_lines (quote_id, position, type, designation, description, quantity_milli,
    unit, unit_price_ht_cents, vat_rate_bp, total_ht_cents)
  select v_draft, l.position, l.type, l.designation, l.description, l.quantity_milli, l.unit,
    l.unit_price_ht_cents, l.vat_rate_bp, l.total_ht_cents
  from public.quote_lines l
  where l.quote_id = q.id;
  -- Coûts privés de l'artisan (ADR 0294) : repris avec les lignes.
  insert into public.quote_line_costs (quote_id, position, unit_cost_cents, work_id, origin)
  select v_draft, c.position, c.unit_cost_cents, c.work_id, c.origin
  from public.quote_line_costs c
  where c.quote_id = q.id;
  perform app.refresh_quote_totals(v_draft);

  perform public.transition_chantier(q.chantier_id, 'renouvellement_devis', jsonb_build_object(
    'quote_id', q.id, 'numero', q.numero, 'valid_until', q.valid_until));
  return v_draft;
end;
$$;
revoke execute on function public.artisan_renew_quote(uuid) from public, anon;
grant execute on function public.artisan_renew_quote(uuid) to authenticated;
