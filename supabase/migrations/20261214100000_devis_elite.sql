-- Lot 111 · A (F-284, ADR 0479) : l'éditeur de devis « élite ».
-- Parties imprimées avec sous-totaux, lignes en option (hors total), unité libre, remise du devis
-- (en % ou en euros, répartie sur les taux de TVA), note propre au devis, modèles de devis.
-- Rien ne change pour un devis qui n'utilise pas ces nouveautés : colonnes facultatives, clés du
-- document ajoutées seulement quand elles servent, mêmes totaux sans remise ni option.

-- ---------------------------------------------------------------------------
-- Lignes : partie, option, unité libre
-- ---------------------------------------------------------------------------
alter table public.quote_lines
  add column section text check (section is null or char_length(btrim(section)) between 1 and 80),
  add column is_option boolean not null default false,
  -- Unité libre (« le lot », « la pièce ») : affichée à la place de l'unité de la liste.
  add column unit_label text check (unit_label is null or char_length(btrim(unit_label)) between 1 and 20);

-- ---------------------------------------------------------------------------
-- Devis : remise et note
-- ---------------------------------------------------------------------------
alter table public.quotes
  -- Remise en pourcentage (centièmes de point : 500 = 5 %) ou en euros HT, jamais les deux.
  add column discount_percent_bp integer check (discount_percent_bp is null or discount_percent_bp between 1 and 10000),
  add column discount_amount_cents bigint check (discount_amount_cents is null or discount_amount_cents between 1 and 1000000000),
  -- Remise appliquée (centimes HT), calculée par app.refresh_quote_totals.
  add column discount_ht_cents bigint not null default 0 check (discount_ht_cents >= 0),
  add column note text check (note is null or char_length(btrim(note)) between 1 and 1000),
  add constraint quotes_une_seule_remise check (discount_percent_bp is null or discount_amount_cents is null);

-- Totaux (même calcul que quoteTotals dans @menao/core) :
-- 1. total HT de chaque ligne hors options, sommé par taux de TVA ;
-- 2. remise = pourcentage du total (arrondi au plus proche) ou montant fixe, plafonnée au total ;
-- 3. remise répartie au prorata des bases : chaque taux sauf le plus gros reçoit sa part arrondie,
--    le plus gros (à égalité, le taux le plus bas) prend le reste ;
-- 4. TVA par taux sur la base remisée, arrondie au plus proche.
-- TODO(legal) : répartition de la remise entre les taux à faire valider par l'expert-comptable.
create or replace function app.refresh_quote_totals(p_quote_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with bases as (
    select vat_rate_bp, sum(total_ht_cents)::bigint as base
    from public.quote_lines
    where quote_id = p_quote_id and not is_option
    group by vat_rate_bp
  ),
  gross as (select coalesce(sum(base), 0)::bigint as total from bases),
  discount as (
    select least(g.total, case
      when q.discount_percent_bp is not null then round(g.total::numeric * q.discount_percent_bp / 10000)::bigint
      when q.discount_amount_cents is not null then q.discount_amount_cents
      else 0 end)::bigint as amount
    from public.quotes q, gross g
    where q.id = p_quote_id
  ),
  ranked as (
    select b.vat_rate_bp, b.base,
      row_number() over (order by b.base desc, b.vat_rate_bp) as rk,
      case when g.total = 0 then 0
        else round(d.amount::numeric * b.base / g.total)::bigint end as share
    from bases b, gross g, discount d
  ),
  shares as (
    select r.vat_rate_bp, r.base,
      case when r.rk = 1
        then d.amount - coalesce((select sum(r2.share) from ranked r2 where r2.rk > 1), 0)
        else r.share end as cut
    from ranked r, discount d
  ),
  vat as (
    select vat_rate_bp, (base - cut) as base,
      round((base - cut)::numeric * vat_rate_bp / 10000)::bigint as tva
    from shares
  )
  update public.quotes set
    discount_ht_cents = coalesce((select amount from discount), 0),
    total_ht_cents = coalesce((select sum(base) from vat), 0),
    total_tva_cents = coalesce((select sum(tva) from vat), 0),
    total_ttc_cents = coalesce((select sum(base + tva) from vat), 0),
    vat_breakdown = coalesce(
      (select jsonb_agg(jsonb_build_object('rateBp', vat_rate_bp, 'baseHtCents', base, 'tvaCents', tva)
                        order by vat_rate_bp) from vat),
      '[]'::jsonb)
  where id = p_quote_id
$$;

-- Enregistrement des lignes : mêmes règles, plus partie, option et unité libre.
CREATE OR REPLACE FUNCTION public.artisan_save_quote_draft(p_chantier_id uuid, p_lines jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_chantier public.chantiers;
  v_assujetti boolean;
  v_quote uuid;
begin
  select * into v_chantier from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_owned_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v_chantier.status not in ('rdv_planifie', 'devis_en_revision') then
    raise exception 'Ce chantier n''attend pas de devis' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Lignes du devis invalides' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) > 200 then
    raise exception 'Un devis compte 200 lignes au plus' using errcode = '22023';
  end if;
  select coalesce(assujetti_tva, true) into v_assujetti from public.artisans where id = v_chantier.artisan_id;

  select id into v_quote from public.quotes
  where chantier_id = p_chantier_id and status = 'brouillon'
  for update;
  if not found then
    insert into public.quotes (chantier_id, artisan_id, version)
    values (p_chantier_id, v_chantier.artisan_id,
      coalesce((select max(version) from public.quotes where chantier_id = p_chantier_id), 0) + 1)
    returning id into v_quote;
  end if;

  delete from public.quote_lines where quote_id = v_quote;
  insert into public.quote_lines (quote_id, position, type, designation, description, quantity_milli,
    unit, unit_price_ht_cents, vat_rate_bp, total_ht_cents, section, is_option, unit_label)
  select v_quote, l.ord::smallint,
    (l.value ->> 'type')::public.quote_line_type,
    btrim(l.value ->> 'designation'),
    nullif(btrim(l.value ->> 'description'), ''),
    (l.value ->> 'quantityMilli')::integer,
    (l.value ->> 'unit')::public.quote_unit,
    (l.value ->> 'unitPriceHtCents')::integer,
    (l.value ->> 'vatRateBp')::smallint,
    app.quote_line_total((l.value ->> 'quantityMilli')::integer, (l.value ->> 'unitPriceHtCents')::integer),
    -- Lot 111 (F-284) : partie, ligne en option, unité libre ; absents = comme avant.
    nullif(btrim(l.value ->> 'section'), ''),
    coalesce((l.value ->> 'isOption')::boolean, false),
    nullif(btrim(l.value ->> 'unitLabel'), '')
  from jsonb_array_elements(p_lines) with ordinality as l(value, ord);

  -- Au moins une ligne comptée dans le total quand le devis en a (les options ne suffisent pas).
  if exists (select 1 from public.quote_lines where quote_id = v_quote)
     and not exists (select 1 from public.quote_lines where quote_id = v_quote and not is_option) then
    raise exception 'Un devis ne peut pas contenir que des options' using errcode = '22023';
  end if;

  -- Franchise en base (art. 293 B du CGI) : 0 % seulement ; sinon 5,5 %, 10 % ou 20 %.
  if exists (
    select 1 from public.quote_lines
    where quote_id = v_quote and (vat_rate_bp = 0) = v_assujetti
  ) then
    raise exception 'Taux de TVA incompatible avec votre régime de TVA' using errcode = '22023';
  end if;

  perform app.refresh_quote_totals(v_quote);
  return v_quote;
end;
$function$;

-- Remise et note du brouillon (l'éditeur les enregistre avec les lignes).
create function public.artisan_set_quote_terms(
  p_quote_id uuid,
  p_discount_percent_bp integer,
  p_discount_amount_cents bigint,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_discount_percent_bp is not null and p_discount_amount_cents is not null then
    raise exception 'Une seule remise : en pourcentage ou en euros' using errcode = '22023';
  end if;
  update public.quotes set
    discount_percent_bp = nullif(p_discount_percent_bp, 0),
    discount_amount_cents = nullif(p_discount_amount_cents, 0),
    note = nullif(btrim(p_note), '')
  where id = p_quote_id and status = 'brouillon' and artisan_id = app.my_owned_artisan_id();
  if not found then
    raise exception 'Brouillon introuvable' using errcode = '42501';
  end if;
  perform app.refresh_quote_totals(p_quote_id);
exception
  when check_violation then
    raise exception 'Remise ou note invalide' using errcode = '22023';
end;
$$;
revoke execute on function public.artisan_set_quote_terms(uuid, integer, bigint, text) from public, anon;
grant execute on function public.artisan_set_quote_terms(uuid, integer, bigint, text) to authenticated;

-- Document du devis : partie, option, unité libre, remise et note du devis quand il y en a.
CREATE OR REPLACE FUNCTION app.quote_live_document(p_quote_id uuid)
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
    'client', jsonb_build_object('first_name', cp.first_name, 'last_name', cp.last_name),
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
  where q.id = p_quote_id
$function$;

-- Nouvelle version d'un devis expiré : nouveautés reprises.
CREATE OR REPLACE FUNCTION public.artisan_renew_quote(p_quote_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.quotes;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_draft uuid;
begin
  select * into q from public.quotes
  where id = p_quote_id and artisan_id = app.my_owned_artisan_id()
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
    unit, unit_price_ht_cents, vat_rate_bp, total_ht_cents, section, is_option, unit_label)
  select v_draft, l.position, l.type, l.designation, l.description, l.quantity_milli, l.unit,
    l.unit_price_ht_cents, l.vat_rate_bp, l.total_ht_cents, l.section, l.is_option, l.unit_label
  from public.quote_lines l
  where l.quote_id = q.id;
  -- Remise et note du devis (lot 111) : reprises avec les lignes.
  update public.quotes set discount_percent_bp = q.discount_percent_bp,
    discount_amount_cents = q.discount_amount_cents, note = q.note
  where id = v_draft;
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
$function$;

-- Demande de modification du client : nouveautés et coûts privés repris.
CREATE OR REPLACE FUNCTION public.particulier_request_quote_revision(p_quote_id uuid, p_message text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.quotes;
  v_message text := btrim(coalesce(p_message, ''));
  v_draft uuid;
begin
  select q2.* into q from public.quotes q2
  join public.chantiers c on c.id = q2.chantier_id
  where q2.id = p_quote_id and c.particulier_id = auth.uid()
  for update of q2;
  if not found then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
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
  -- Coûts privés de l'artisan : repris aussi (ils se perdaient à chaque demande de modification).
  insert into public.quote_line_costs (quote_id, position, unit_cost_cents, work_id, origin)
  select v_draft, c.position, c.unit_cost_cents, c.work_id, c.origin
  from public.quote_line_costs c
  where c.quote_id = q.id;
  perform app.refresh_quote_totals(v_draft);

  perform public.transition_chantier(q.chantier_id, 'revision_demandee', jsonb_build_object(
    'quote_id', q.id, 'numero', q.numero, 'message', v_message));
  return v_draft;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Modèles de devis : lignes enregistrées sous un nom, réutilisables dans tout brouillon
-- ---------------------------------------------------------------------------
create table public.quote_templates (
  id uuid primary key default gen_random_uuid(),
  artisan_id uuid not null references public.artisans (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Lignes au format de l'éditeur (clés de artisan_save_quote_draft, coûts compris), 200 au plus.
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 200),
  discount_percent_bp integer check (discount_percent_bp is null or discount_percent_bp between 1 and 10000),
  note text check (note is null or char_length(btrim(note)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (artisan_id, name)
);
create index quote_templates_artisan_idx on public.quote_templates (artisan_id, updated_at desc);
create trigger quote_templates_set_updated_at before update on public.quote_templates
  for each row execute function app.set_updated_at();
alter table public.quote_templates enable row level security;
-- L'argent est réservé au patron (ADR 0466) : lecture par l'entreprise du patron seulement ;
-- écriture par les fonctions ci-dessous.
revoke all on public.quote_templates from anon, authenticated;
grant select on public.quote_templates to authenticated;
create policy "quote_templates : le patron seul"
  on public.quote_templates for select to authenticated
  using (artisan_id = (select app.my_owned_artisan_id()));

-- Enregistre (ou remplace, même nom) un modèle ; 50 modèles au plus.
create function public.artisan_save_quote_template(
  p_name text,
  p_lines jsonb,
  p_discount_percent_bp integer default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  v_id uuid;
begin
  if v_artisan is null then
    raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
  end if;
  if (select count(*) from public.quote_templates where artisan_id = v_artisan
      and name <> btrim(coalesce(p_name, ''))) >= 50 then
    raise exception 'Cinquante modèles au plus : supprimez-en un' using errcode = '22023';
  end if;
  insert into public.quote_templates (artisan_id, name, lines, discount_percent_bp, note)
  values (v_artisan, btrim(p_name), p_lines, nullif(p_discount_percent_bp, 0), nullif(btrim(p_note), ''))
  on conflict (artisan_id, name) do update
    set lines = excluded.lines, discount_percent_bp = excluded.discount_percent_bp, note = excluded.note
  returning id into v_id;
  return v_id;
exception
  when check_violation or not_null_violation then
    raise exception 'Nom ou lignes du modèle invalides' using errcode = '22023';
end;
$$;
revoke execute on function public.artisan_save_quote_template(text, jsonb, integer, text) from public, anon;
grant execute on function public.artisan_save_quote_template(text, jsonb, integer, text) to authenticated;

create function public.artisan_delete_quote_template(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.quote_templates where id = p_id and artisan_id = app.my_owned_artisan_id();
  if not found then
    raise exception 'Modèle introuvable' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.artisan_delete_quote_template(uuid) from public, anon;
grant execute on function public.artisan_delete_quote_template(uuid) to authenticated;
