-- F-458 (ADR 0620) : l'assistante écrit vraiment le devis, prépare factures, règlements, avoirs,
-- situations et avenants, change les réglages de devis, le carnet et les horaires. Chaque geste
-- passe par les fonctions déjà en place, avec les droits de la personne ; ce qui s'annule vérifie
-- d'abord que rien n'a changé depuis.

-- 1. Un devis entier tient dans un geste ; un devis se dicte d'une traite.
alter table public.assistant_actions drop constraint assistant_actions_args_check;
alter table public.assistant_actions add constraint assistant_actions_args_check
  check (jsonb_typeof(args) = 'object' and pg_column_size(args) <= 400000);
alter table public.assistant_actions drop constraint assistant_actions_view_check;
alter table public.assistant_actions add constraint assistant_actions_view_check
  check (jsonb_typeof(view) = 'object' and pg_column_size(view) <= 150000);

-- 2. États gardés pour revenir en arrière.
create function app.assistant_quote(p_quote_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'lignes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', l.type, 'designation', l.designation, 'description', l.description,
        'quantityMilli', l.quantity_milli, 'unit', l.unit, 'unitLabel', l.unit_label,
        'unitPriceHtCents', l.unit_price_ht_cents, 'vatRateBp', l.vat_rate_bp,
        'section', l.section, 'isOption', l.is_option) order by l.position)
      from public.quote_lines l where l.quote_id = q.id), '[]'::jsonb),
    'couts', coalesce((
      select jsonb_agg(jsonb_build_object('position', c.position, 'unitCostCents', c.unit_cost_cents,
        'workId', c.work_id, 'origin', c.origin) order by c.position)
      from public.quote_line_costs c where c.quote_id = q.id), '[]'::jsonb),
    'remise_bp', q.discount_percent_bp, 'remise_cents', q.discount_amount_cents, 'note', q.note)
  from public.quotes q where q.id = p_quote_id
$$;

create function app.assistant_set_quote(p_chantier_id uuid, p_state jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_quote uuid;
begin
  v_quote := public.artisan_save_quote_draft(p_chantier_id, p_state -> 'lignes');
  perform public.artisan_save_quote_costs(v_quote, p_state -> 'couts');
  perform public.artisan_set_quote_terms(v_quote, (p_state ->> 'remise_bp')::int,
    (p_state ->> 'remise_cents')::bigint, p_state ->> 'note');
  return v_quote;
end;
$$;

create function app.assistant_amendment(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'lignes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'direction', l.direction, 'type', l.type, 'designation', l.designation,
        'description', l.description, 'quantityMilli', l.quantity_milli, 'unit', l.unit,
        'unitPriceHtCents', l.unit_price_ht_cents, 'vatRateBp', l.vat_rate_bp,
        'quoteLineId', l.quote_line_id) order by l.position)
      from public.quote_amendment_lines l where l.amendment_id = a.id), '[]'::jsonb),
    'jours', a.extra_days, 'mode', a.payment_mode, 'acompte', a.deposit_percent)
  from public.quote_amendments a where a.id = p_id
$$;

-- Réglages de devis, sous les noms des gestes ; seules les clés données changent.
create function app.assistant_quote_settings(p_artisan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'acompte', a.default_deposit_percent, 'demarrage', a.default_start_percent,
    'tva_bp', s.default_vat_bp, 'validite', coalesce(s.validity_days, 30), 'note', s.quote_note,
    'relance_jours', coalesce(s.quote_reminder_days, 3),
    'relance_avant_fin', coalesce(s.quote_reminder_before_end, true),
    'relance_message', s.quote_reminder_message, 'prix_heure_cents', s.hour_price_cents)
  from public.artisans a
  left join public.artisan_pricing_settings s on s.artisan_id = a.id
  where a.id = p_artisan
$$;

create function app.assistant_set_quote_settings(p_artisan uuid, p_values jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb := app.assistant_quote_settings(p_artisan) || p_values;
begin
  if p_values ?| array['acompte', 'demarrage'] then
    perform public.set_payment_defaults((v ->> 'acompte')::int, (v ->> 'demarrage')::int);
  end if;
  if p_values ?| array['tva_bp', 'validite', 'note'] then
    perform public.artisan_set_quote_presentation((v ->> 'tva_bp')::int, (v ->> 'validite')::int, v ->> 'note');
  end if;
  if p_values ?| array['relance_jours', 'relance_avant_fin'] then
    perform public.artisan_set_quote_reminders((v ->> 'relance_jours')::int,
      (v ->> 'relance_avant_fin')::boolean, v ->> 'relance_message');
  end if;
  if p_values ? 'prix_heure_cents' then
    if (v ->> 'prix_heure_cents')::int not between 1 and 100000 then
      raise exception 'Prix de l''heure invalide' using errcode = '22023';
    end if;
    insert into public.artisan_pricing_settings (artisan_id, hour_price_cents)
    values (p_artisan, (v ->> 'prix_heure_cents')::int)
    on conflict (artisan_id) do update set hour_price_cents = excluded.hour_price_cents;
  end if;
end;
$$;

create function app.assistant_hours(p_artisan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('weekday', h.weekday,
    'start', to_char(h.start_time, 'HH24:MI'), 'end', to_char(h.end_time, 'HH24:MI'))
    order by h.weekday, h.start_time), '[]'::jsonb)
  from public.artisan_hours h where h.artisan_id = p_artisan
$$;

-- Partie d'un objet : les mêmes clés que `p_keys`.
create function app.assistant_keys(p_value jsonb, p_keys jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, p_value -> k), '{}'::jsonb) from jsonb_object_keys(p_keys) k
$$;

-- Visites d'un chantier, pour voir si elles ont bougé.
create function app.assistant_visits(p_chantier uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'debut', v.starts_at,
    'duree', v.duration_minutes, 'etat', v.status) order by v.starts_at, v.id), '[]'::jsonb)
  from public.appointments v where v.chantier_id = p_chantier
$$;

-- Quelque chose a-t-il été rangé dans ce chantier depuis sa création ? Toute table qui s'y rattache
-- compte, celles à venir aussi ; hors journal, visites (comparées à part) et simples renvois.
create function app.assistant_chantier_used(p_chantier uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  t record;
  v_used boolean;
begin
  for t in
    select k.conrelid::regclass as rel, a.attname as col
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
    where k.contype = 'f' and k.confrelid = 'public.chantiers'::regclass
      and k.conrelid not in ('public.chantier_events'::regclass, 'public.appointments'::regclass,
        'public.message_reads'::regclass, 'public.secretary_calls'::regclass, 'public.assistant_reminders'::regclass)
  loop
    execute format('select exists (select 1 from %s x where x.%I = $1)', t.rel, t.col) into v_used using p_chantier;
    if v_used then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

-- 3. Gestes d'argent, de réglage et de carnet : au patron seul, sauf l'annulation d'un chantier et
-- les horaires, qui gardent le contrôle de leur propre fonction. `resultat` : ce que le geste a créé.
create function app.assistant_run_office(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  v_chantier uuid := (p_args ->> 'chantier_id')::uuid;
  v_client uuid := (p_args ->> 'client_id')::uuid;
  v_new_client boolean := false;
  v_id uuid;
  v_old jsonb;
  v_done jsonb;
  v_settled boolean := false;
  v_at timestamptz;
  q public.quotes;
  am public.quote_amendments;
  w public.artisan_works;
begin
  if v_owner is null and p_kind not in ('annuler_chantier', 'horaires') then
    raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
  end if;
  case p_kind
    when 'nouveau_chantier' then
      if v_client is null then
        v_client := public.artisan_save_client(null, p_args -> 'client');
        v_new_client := true;
      end if;
      v_id := public.artisan_create_client_chantier(v_client, p_args ->> 'titre', p_args ->> 'adresse',
        p_args ->> 'code_postal', p_args ->> 'ville');
      if jsonb_typeof(p_args -> 'visite') = 'object' then
        perform public.artisan_plan_client_visit(v_id, (p_args #>> '{visite,date}')::date,
          (p_args #>> '{visite,heure}')::time, coalesce((p_args #>> '{visite,duree}')::int, 60));
      end if;
      return jsonb_build_object('id', v_id, 'client', case when v_new_client then v_client end,
        'pose', app.assistant_visits(v_id),
        'resultat', jsonb_build_object('chantier_id', v_id, 'client_id', v_client));

    when 'devis' then
      select * into q from public.quotes
      where chantier_id = v_chantier and artisan_id = v_owner and status = 'brouillon'
      for update;
      -- Repris ailleurs depuis la lecture : ses changements ne s'écrasent pas.
      if q.id is distinct from (p_args ->> 'devis_id')::uuid
         or q.updated_at is distinct from (p_args ->> 'base')::timestamptz then
        raise exception 'Ce devis vient de changer ailleurs : relisez-le, puis redemandez' using errcode = '22023';
      end if;
      if q.id is not null then
        v_old := app.assistant_quote(q.id);
      end if;
      v_id := app.assistant_set_quote(v_chantier, p_args);
      if p_args ->> 'demande_id' is not null then
        update public.quote_auto_drafts set settled_at = now()
        where request_id = (p_args ->> 'demande_id')::uuid and artisan_id = v_owner and settled_at is null;
        v_settled := found;
      end if;
      select updated_at into v_at from public.quotes where id = v_id;
      return jsonb_build_object('id', v_id, 'avant', v_old, 'pose', v_at,
        'demande', case when v_settled then p_args -> 'demande_id' end,
        'resultat', jsonb_build_object('devis_id', v_id));

    when 'envoyer_devis' then
      select * into q from public.quotes
      where id = (p_args ->> 'devis_id')::uuid and artisan_id = v_owner
      for update;
      if q.updated_at is distinct from (p_args ->> 'base')::timestamptz then
        raise exception 'Ce devis a changé depuis cette carte : redemandez l''envoi' using errcode = '22023';
      end if;
      return jsonb_build_object('resultat', jsonb_build_object('devis_id', q.id, 'numero',
        public.artisan_send_quote(q.id, (p_args ->> 'acompte')::int, (p_args ->> 'debut')::date,
          (p_args ->> 'duree')::int, false, (p_args ->> 'demarrage')::int, (p_args ->> 'valable')::date)));

    when 'refaire_devis' then
      return jsonb_build_object('resultat', jsonb_build_object('devis_id',
        public.artisan_renew_quote((p_args ->> 'devis_id')::uuid)));

    when 'relance_devis' then
      perform public.artisan_remind_quote((p_args ->> 'devis_id')::uuid);
      return null;

    when 'facture' then
      if v_client is null then
        v_client := public.artisan_save_client(null, p_args -> 'client');
      end if;
      v_done := public.artisan_issue_free_invoice((p_args ->> 'id')::uuid, v_client, p_args ->> 'titre',
        p_args -> 'lignes', (p_args ->> 'echeance')::date,
        case when jsonb_typeof(p_args -> 'paye') = 'object' then p_args -> 'paye' end);
      return jsonb_build_object('resultat', jsonb_build_object('client_id', v_client,
        'facture_id', v_done -> 'invoice_id', 'numero', v_done -> 'numero'));

    when 'reglement' then
      v_done := public.artisan_record_settlement((p_args ->> 'id')::uuid, v_chantier,
        (p_args ->> 'tranche')::public.payment_kind, p_args ->> 'moyen', (p_args ->> 'recu_le')::date,
        p_args ->> 'reference', (p_args ->> 'avenant_id')::uuid);
      return jsonb_build_object('resultat', jsonb_build_object(
        'facture_id', v_done -> 'invoice_id', 'numero', v_done -> 'numero'));

    when 'reglement_facture' then
      perform public.artisan_settle_invoice((p_args ->> 'facture_id')::uuid, p_args ->> 'moyen',
        (p_args ->> 'recu_le')::date, p_args ->> 'reference');
      return null;

    when 'avoir' then
      v_done := public.artisan_issue_credit_note((p_args ->> 'id')::uuid, (p_args ->> 'facture_id')::uuid,
        (p_args ->> 'montant_cents')::bigint, p_args ->> 'motif');
      return jsonb_build_object('resultat', jsonb_build_object(
        'facture_id', v_done -> 'invoice_id', 'numero', v_done -> 'numero'));

    when 'situation' then
      v_done := public.artisan_issue_situation((p_args ->> 'id')::uuid, v_chantier, p_args -> 'avancement');
      return jsonb_build_object('resultat', jsonb_build_object(
        'facture_id', v_done -> 'invoice_id', 'numero', v_done -> 'numero'));

    when 'avenant' then
      select * into am from public.quote_amendments
      where chantier_id = v_chantier and artisan_id = v_owner and status = 'brouillon'
      order by created_at desc limit 1
      for update;
      if am.id is distinct from (p_args ->> 'avenant_id')::uuid
         or am.updated_at is distinct from (p_args ->> 'base')::timestamptz then
        raise exception 'Cet avenant vient de changer ailleurs : relisez-le, puis redemandez' using errcode = '22023';
      end if;
      if am.id is not null then
        v_old := app.assistant_amendment(am.id);
      end if;
      v_id := public.artisan_save_amendment(am.id, v_chantier, p_args -> 'lignes', (p_args ->> 'jours')::int,
        null, null, p_args ->> 'mode', (p_args ->> 'acompte')::int);
      select updated_at into v_at from public.quote_amendments where id = v_id;
      return jsonb_build_object('id', v_id, 'avant', v_old, 'pose', v_at,
        'resultat', jsonb_build_object('avenant_id', v_id));

    when 'envoyer_avenant' then
      select * into am from public.quote_amendments
      where id = (p_args ->> 'avenant_id')::uuid and artisan_id = v_owner
      for update;
      if am.updated_at is distinct from (p_args ->> 'base')::timestamptz then
        raise exception 'Cet avenant a changé depuis cette carte : redemandez l''envoi' using errcode = '22023';
      end if;
      perform public.artisan_send_amendment(am.id);
      return null;

    when 'reglages_devis' then
      v_old := app.assistant_keys(app.assistant_quote_settings(v_owner), p_args);
      perform app.assistant_set_quote_settings(v_owner, p_args);
      return jsonb_build_object('avant', v_old,
        'pose', app.assistant_keys(app.assistant_quote_settings(v_owner), p_args));

    when 'ouvrage' then
      select * into w from public.artisan_works
      where artisan_id = v_owner and lower(designation) = lower(btrim(p_args ->> 'designation'))
        and unit = (p_args ->> 'unite')::public.quote_unit
      for update;
      if found then
        update public.artisan_works
        set manual_price_cents = (p_args ->> 'prix_cents')::int, price_cents = (p_args ->> 'prix_cents')::int
        where id = w.id;
        return jsonb_build_object('id', w.id, 'pose', p_args -> 'prix_cents',
          'avant', jsonb_build_object('fixe', w.manual_price_cents, 'prix', w.price_cents));
      end if;
      v_id := public.artisan_save_work(jsonb_build_object('designation', p_args ->> 'designation',
        'unit', p_args ->> 'unite', 'manualPriceCents', p_args -> 'prix_cents',
        'vatRateBp', (select s.default_vat_bp from public.artisan_pricing_settings s where s.artisan_id = v_owner)),
        '[]'::jsonb);
      update public.artisan_works set price_cents = manual_price_cents where id = v_id;
      return jsonb_build_object('id', v_id, 'pose', p_args -> 'prix_cents');

    when 'modifier_client' then
      select to_jsonb(c) into v_old from public.clients c where c.id = v_client and c.artisan_id = v_owner for update;
      if v_old is null then
        raise exception 'Client introuvable' using errcode = '42501';
      end if;
      perform public.artisan_save_client(v_client, v_old || (p_args -> 'champs'));
      select to_jsonb(c) into v_done from public.clients c where c.id = v_client;
      return jsonb_build_object('id', v_client, 'avant', app.assistant_keys(v_old, p_args -> 'champs'),
        'pose', app.assistant_keys(v_done, p_args -> 'champs'));

    when 'annuler_chantier' then
      perform public.artisan_cancel_chantier(v_chantier, p_args ->> 'motif');
      return null;

    when 'horaires' then
      v_id := app.my_manager_artisan_id();
      v_old := app.assistant_hours(v_id);
      perform public.set_artisan_hours(p_args -> 'horaires');
      return jsonb_build_object('avant', v_old, 'pose', app.assistant_hours(v_id));
    else
      return null;
  end case;
end;
$$;

create function app.assistant_undo_office(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  v_id uuid := (p_undo ->> 'id')::uuid;
  v_client uuid := (p_undo ->> 'client')::uuid;
  v_first boolean := jsonb_typeof(coalesce(p_undo -> 'avant', 'null'::jsonb)) = 'null';
  v_now jsonb;
  q public.quotes;
  a public.quote_amendments;
begin
  if v_owner is null and p_kind <> 'horaires' then
    raise exception 'Réservé au patron de l''entreprise' using errcode = '42501';
  end if;
  case p_kind
    when 'nouveau_chantier' then
      perform 1 from public.chantiers c
      where c.id = v_id and c.artisan_id = v_owner and c.status = 'rdv_planifie'
      for update;
      if not found or app.assistant_visits(v_id) is distinct from p_undo -> 'pose'
         or app.assistant_chantier_used(v_id) then
        raise exception 'Ce chantier a déjà servi (devis, visite, note, dépense) : annulez-le depuis sa page'
          using errcode = '22023';
      end if;
      delete from public.chantiers c where c.id = v_id;
      if v_client is not null then
        perform app.assistant_undo_first('client', jsonb_build_object('id', v_client));
      end if;

    when 'devis' then
      select * into q from public.quotes where id = v_id and artisan_id = v_owner for update;
      if not found or q.status <> 'brouillon' or q.updated_at is distinct from (p_undo ->> 'pose')::timestamptz then
        raise exception 'Ce devis a changé depuis : corrigez-le directement dans sa page' using errcode = '22023';
      end if;
      if v_first then
        delete from public.quotes where id = q.id;
        update public.quote_auto_drafts set settled_at = null
        where request_id = (p_undo ->> 'demande')::uuid and artisan_id = v_owner;
      else
        perform app.assistant_set_quote(q.chantier_id, p_undo -> 'avant');
      end if;

    when 'avenant' then
      select * into a from public.quote_amendments where id = v_id and artisan_id = v_owner for update;
      if not found or a.status <> 'brouillon' or a.updated_at is distinct from (p_undo ->> 'pose')::timestamptz then
        raise exception 'Cet avenant a changé depuis : corrigez-le directement dans sa page' using errcode = '22023';
      end if;
      if v_first then
        perform public.artisan_delete_amendment(a.id);
      else
        perform public.artisan_save_amendment(a.id, a.chantier_id, p_undo #> '{avant,lignes}',
          (p_undo #>> '{avant,jours}')::int, null, null, p_undo #>> '{avant,mode}',
          (p_undo #>> '{avant,acompte}')::int);
      end if;

    when 'reglages_devis' then
      if app.assistant_keys(app.assistant_quote_settings(v_owner), p_undo -> 'avant')
         is distinct from p_undo -> 'pose' then
        raise exception 'Ces réglages ont changé depuis : corrigez-les dans leur page' using errcode = '22023';
      end if;
      -- Un prix de l'heure jamais réglé redevient vide.
      if p_undo -> 'avant' ? 'prix_heure_cents' and p_undo #>> '{avant,prix_heure_cents}' is null then
        update public.artisan_pricing_settings set hour_price_cents = null where artisan_id = v_owner;
        p_undo := p_undo #- '{avant,prix_heure_cents}';
      end if;
      perform app.assistant_set_quote_settings(v_owner, p_undo -> 'avant');

    when 'ouvrage' then
      if v_first then
        delete from public.artisan_works w
        where w.id = v_id and w.artisan_id = v_owner and to_jsonb(w.manual_price_cents) = p_undo -> 'pose';
      else
        update public.artisan_works w
        set manual_price_cents = (p_undo #>> '{avant,fixe}')::int, price_cents = (p_undo #>> '{avant,prix}')::int
        where w.id = v_id and w.artisan_id = v_owner and to_jsonb(w.manual_price_cents) = p_undo -> 'pose';
      end if;
      if not found then
        raise exception 'Ce prix a changé depuis : corrigez-le dans votre bibliothèque' using errcode = '22023';
      end if;

    when 'modifier_client' then
      select to_jsonb(c) into v_now from public.clients c where c.id = v_id and c.artisan_id = v_owner for update;
      if v_now is null or app.assistant_keys(v_now, p_undo -> 'pose') is distinct from p_undo -> 'pose' then
        raise exception 'Cette fiche a changé depuis : corrigez-la directement' using errcode = '22023';
      end if;
      perform public.artisan_save_client(v_id, v_now || (p_undo -> 'avant'));

    when 'horaires' then
      if app.assistant_hours(app.my_manager_artisan_id()) is distinct from p_undo -> 'pose' then
        raise exception 'Vos horaires ont changé depuis : corrigez-les dans leur page' using errcode = '22023';
      end if;
      perform public.set_artisan_hours(p_undo -> 'avant');
    else
      raise exception 'Ce geste ne s''annule pas' using errcode = '22023';
  end case;
end;
$$;

-- 4. Branchement sur les gestes déjà en place.
alter function app.assistant_run(text, jsonb) rename to assistant_run_second;
alter function app.assistant_undo(text, jsonb) rename to assistant_undo_second;

create function app.assistant_office_kinds() returns text[]
language sql immutable set search_path = '' as $$
  select array['nouveau_chantier', 'devis', 'envoyer_devis', 'refaire_devis', 'relance_devis', 'facture',
    'reglement', 'reglement_facture', 'avoir', 'situation', 'avenant', 'envoyer_avenant', 'reglages_devis',
    'ouvrage', 'modifier_client', 'annuler_chantier', 'horaires']
$$;

create function app.assistant_run(p_kind text, p_args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = any (app.assistant_office_kinds()) then
    return app.assistant_run_office(p_kind, p_args);
  end if;
  return app.assistant_run_second(p_kind, p_args);
end;
$$;

create function app.assistant_undo(p_kind text, p_undo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = any (app.assistant_office_kinds()) then
    perform app.assistant_undo_office(p_kind, p_undo);
  else
    perform app.assistant_undo_second(p_kind, p_undo);
  end if;
end;
$$;

revoke all on function app.assistant_quote(uuid), app.assistant_set_quote(uuid, jsonb), app.assistant_amendment(uuid),
  app.assistant_quote_settings(uuid), app.assistant_set_quote_settings(uuid, jsonb), app.assistant_hours(uuid),
  app.assistant_visits(uuid), app.assistant_chantier_used(uuid),
  app.assistant_keys(jsonb, jsonb), app.assistant_run_office(text, jsonb), app.assistant_undo_office(text, jsonb),
  app.assistant_office_kinds(), app.assistant_run(text, jsonb), app.assistant_undo(text, jsonb)
  from public, anon, authenticated;

create or replace function public.assistant_run_action(p_action_id uuid, p_text text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a public.assistant_actions;
  f public.assistant_actions;
  v_undo jsonb;
  v_made jsonb;
begin
  select * into a from public.assistant_actions
  where id = p_action_id and user_id = (select auth.uid()) and artisan_id = app.assistant_artisan()
  for update;
  if not found then
    raise exception 'Geste introuvable' using errcode = '42501';
  end if;
  if a.status <> 'a_confirmer' then
    return jsonb_build_object('status', a.status, 'reversible', a.undo is not null);
  end if;
  -- Envoi d'un devis (contrat, article 12.3, ADR 0552) : la case cochée sur la carte, jamais un « oui ».
  if a.args ? 'accord' and p_text is distinct from 'verifie' then
    raise exception 'Cochez la case qui dit que vous avez vérifié ce devis, ou envoyez-le depuis sa page' using errcode = '22023';
  end if;
  if nullif(btrim(p_text), '') is not null and a.args ? 'texte' then
    a.args := a.args || jsonb_build_object('texte', btrim(p_text));
    a.view := a.view || jsonb_build_object('texte', btrim(p_text));
  end if;
  v_undo := app.assistant_run(a.kind, a.args);
  -- Ce que le geste a créé : la carte l'ouvre, l'assistante enchaîne dessus.
  v_made := jsonb_strip_nulls(case when a.kind = 'client' then jsonb_build_object('client_id', v_undo -> 'id')
    else v_undo -> 'resultat' end);
  v_undo := nullif(v_undo - 'resultat', '{}'::jsonb);
  a.view := a.view || jsonb_strip_nulls(jsonb_build_object(
    'chantier', v_made -> 'chantier_id', 'numero', v_made -> 'numero'));

  -- Devis ou avenant repris dans la même réponse : une seule carte, et un seul retour en arrière.
  if a.kind in ('devis', 'avenant') then
    select * into f from public.assistant_actions x
    where x.message_id = a.message_id and x.kind = a.kind and x.status = 'faite'
      and x.args ->> 'chantier_id' = a.args ->> 'chantier_id' and x.undo ->> 'id' = v_undo ->> 'id'
    order by x.position desc limit 1
    for update;
    if f.id is not null and (f.undo ->> 'pose')::timestamptz = (a.args ->> 'base')::timestamptz then
      update public.assistant_actions
      set args = a.args, view = a.view || jsonb_build_object('fait', f.view -> 'fait'), done_at = now(),
        undo = f.undo || jsonb_build_object('pose', v_undo -> 'pose')
      where id = f.id;
      delete from public.assistant_actions where id = a.id;
      return jsonb_strip_nulls(jsonb_build_object('status', 'faite', 'reversible', true, 'resultat', v_made,
        'id', f.id, 'fait', f.view -> 'fait'));
    end if;
  end if;

  if v_undo is not null then
    -- Repères nécessaires pour défaire plus tard.
    v_undo := v_undo || jsonb_strip_nulls(jsonb_build_object(
      'chantier_id', a.args -> 'chantier_id', 'appel_id', a.args -> 'appel_id'));
  end if;
  update public.assistant_actions
  set status = 'faite', done_at = now(), undo = v_undo, args = a.args, view = a.view
  where id = a.id;
  return jsonb_strip_nulls(jsonb_build_object('status', 'faite', 'reversible', v_undo is not null,
    'resultat', v_made));
end;
$$;

-- 5. Demande jusqu'à 5 000 caractères ; fil sans le détail des lignes, déjà dans la carte.
create or replace function public.assistant_ask(p_question text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_quota jsonb;
  v_question uuid;
  v_answer uuid;
begin
  if p_question is null or char_length(btrim(p_question)) not between 1 and 5000 then
    raise exception 'Votre message doit compter entre 1 et 5 000 caractères' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('assistante:' || v_user::text, 0));
  if exists (
    select 1 from public.assistant_messages m
    where m.user_id = v_user and m.status = 'en_cours' and m.created_at > now() - interval '3 minutes'
  ) then
    raise exception 'Une réponse est déjà en préparation' using errcode = '55P03';
  end if;
  update public.assistant_messages set status = 'echec'
  where user_id = v_user and status = 'en_cours';
  v_quota := app.assistant_quota(v_user);
  if (v_quota ->> 'used')::int >= (v_quota ->> 'limit')::int then
    raise exception 'Questions du mois épuisées' using errcode = '53400';
  end if;
  insert into public.assistant_usage as u (user_id, month, questions)
  values (v_user, app.paris_month(now()), 1)
  on conflict (user_id, month) do update set questions = u.questions + 1;
  insert into public.assistant_messages (user_id, artisan_id, role, content)
  values (v_user, v_artisan, 'artisan', btrim(p_question))
  returning id into v_question;
  insert into public.assistant_messages (user_id, artisan_id, role, status, created_at)
  values (v_user, v_artisan, 'assistante', 'en_cours', now() + interval '1 millisecond')
  returning id into v_answer;
  return jsonb_build_object('question_id', v_question, 'reponse_id', v_answer, 'artisan_id', v_artisan);
end;
$$;

create or replace function public.my_assistant_thread(p_limit integer default 30, p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_artisan uuid := app.assistant_artisan();
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 60);
begin
  return jsonb_build_object(
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'role', m.role,
        'status', case when m.status = 'en_cours' and m.created_at < now() - interval '3 minutes'
                       then 'echec' else m.status end,
        'content', m.content,
        'result', m.result,
        'created_at', m.created_at,
        'actions', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', a.id, 'kind', a.kind, 'args', a.args - '{lignes,couts,champs,horaires}'::text[], 'view', a.view, 'status', a.status,
            'reversible', a.undo is not null, 'done_at', a.done_at
          ) order by a.position, a.created_at)
          from public.assistant_actions a where a.message_id = m.id
        ), '[]'::jsonb)
      ) order by m.created_at)
      from (
        select * from public.assistant_messages x
        where x.user_id = v_user and x.artisan_id = v_artisan
          and (p_before is null or x.created_at < p_before)
        order by x.created_at desc
        limit v_limit
      ) m
    ), '[]'::jsonb),
    'rappels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'texte', r.body, 'le', r.remind_at, 'chantier_id', r.chantier_id,
        'chantier', (select c.title from public.chantiers c where c.id = r.chantier_id)
      ) order by r.remind_at)
      from public.assistant_reminders r
      where r.user_id = v_user and r.artisan_id = v_artisan and r.sent_at is null
    ), '[]'::jsonb),
    'memoire', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'texte', n.body) order by n.created_at)
      from public.assistant_notes n
      where n.user_id = v_user and n.artisan_id = v_artisan
    ), '[]'::jsonb)
  );
end;
$$;
