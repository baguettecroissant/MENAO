-- F-428 (ADR 0596) : un dossier ouvert automatiquement est lisible par la personne concernée
-- (« Mes échanges avec MENAO »). Son texte ne garde que des faits ; la consigne pour l'équipe, le
-- motif donné par l'artisan passent dans les notes internes (équipe seulement) ; le téléphone va
-- dans son champ, d'où l'équipe appelle d'un toucher et qui s'efface avec le compte.
-- Fonctions reprises de leur version en service, seuls ces textes changent.

CREATE OR REPLACE FUNCTION app.requests_without_answer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  v_ticket uuid;
begin
  for r in
    select p.id as project_id, p.user_id, p.ville_nom, t.label as metier, u.email,
      coalesce(nullif(btrim(app.scrub_contacts(p.summary)), ''), t.label) as titre,
      (select count(*) from public.requests q where q.project_id = p.id)::int as contactes,
      (select count(*) from public.requests q where q.project_id = p.id and q.status = 'refusee')::int as refus
    from public.projects p
    left join public.trades t on t.code = p.trade_code
    left join auth.users u on u.id = p.user_id
    where p.id in (
      select n.project_id from new_rows n
      join old_rows o on o.id = n.id
      where o.status = 'envoyee' and n.status in ('expiree', 'refusee')
    )
    and not exists (
      select 1 from public.requests q where q.project_id = p.id and q.status in ('envoyee', 'acceptee')
    )
  loop
    perform app.notify(r.user_id, 'demande_sans_reponse', jsonb_build_object(
      'project_id', r.project_id,
      'titre', r.titre,
      'ville', r.ville_nom,
      'artisans', r.contactes,
      'tous_refus', r.refus = r.contactes
    ));
    if r.email is not null and not app.is_demo_account(r.user_id) then
      -- Échéance d'un jour : le client attend.
      insert into public.tickets (type, user_id, project_id, contact_email, subject, message, due_at)
      values ('demande_sans_reponse', r.user_id, r.project_id, lower(r.email),
        left(format('Demande sans réponse : %s%s', coalesce(r.metier, 'projet'),
          coalesce(' à ' || r.ville_nom, '')), 150),
        -- Lu aussi par le client : des faits, sans consigne.
        format('%s artisan%s contacté%s : %s.',
          r.contactes, case when r.contactes > 1 then 's' else '' end,
          case when r.contactes > 1 then 's' else '' end,
          case when r.refus < r.contactes then 'aucune réponse dans les 72 h'
            when r.contactes > 1 then 'tous ont refusé la demande' else 'demande refusée' end),
        now() + interval '1 day')
      returning id into v_ticket;
      insert into public.ticket_notes (ticket_id, author_id, body)
      values (v_ticket, null, 'Proposer d''autres artisans au client, ou élargir la zone.');
    end if;
  end loop;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.artisan_cancel_chantier(p_chantier_id uuid, p_reason text, p_report artisan_report_kind DEFAULT NULL::artisan_report_kind)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.chantiers;
  v_alone boolean;
  v_ticket uuid;
  r record;
begin
  select * into v from public.chantiers
  where id = p_chantier_id and artisan_id = app.my_manager_artisan_id()
  for update;
  if not found then
    raise exception 'Chantier introuvable' using errcode = '42501';
  end if;
  if v.status not in ('rdv_planifie', 'devis_envoye', 'devis_en_revision') then
    raise exception 'Ce chantier ne peut plus être annulé' using errcode = '22023';
  end if;
  -- Plus aucun autre artisan ne suit ce projet : nouvelle sélection (lot 117, ADR 0501).
  v_alone := v.request_id is not null and v.project_id is not null and not exists (
    select 1 from public.requests q
    where q.project_id = v.project_id and q.id <> v.request_id and q.status in ('envoyee', 'acceptee', 'a_verifier')
  );
  perform public.transition_chantier(p_chantier_id, 'annulation', jsonb_strip_nulls(jsonb_build_object(
    'par', 'artisan',
    'motif', nullif(btrim(left(p_reason, 500)), ''),
    'project_id', case when v_alone then v.project_id end,
    'nouvelle_selection', case when v_alone then true end
  )));
  update public.appointments set status = 'annule' where chantier_id = p_chantier_id and status = 'planifie';
  update public.requests set status = 'annulee' where id = v.request_id;

  if p_report is not null then
    insert into public.chantier_reports (chantier_id, project_id, artisan_id, kind)
    values (v.id, v.project_id, v.artisan_id, p_report)
    on conflict (chantier_id) do nothing;
    update public.partner_commissions set
      status = 'annulee',
      review_reason = null,
      cancel_reason = 'Signalée par l''artisan : ' || case p_report
        when 'client_injoignable' then 'client injoignable'
        when 'client_absent' then 'client absent au rendez-vous'
        else 'demande pas sérieuse'
      end
    where project_id = v.project_id and kind = 'demande_qualifiee' and status = 'en_attente';
    -- Mauvaise demande : signalement pour l'équipe (injoignable : avec les 3 essais tracés).
    if v.request_id is not null
       and not exists (select 1 from public.request_reports rr where rr.request_id = v.request_id)
       and (p_report = 'fausse_demande'
            or (p_report = 'client_injoignable' and app.unreachable_proven(v.request_id))) then
      perform app.create_request_report(v.request_id,
        case p_report when 'fausse_demande' then 'pas_serieuse' else 'injoignable' end::public.request_report_reason,
        nullif(btrim(left(p_reason, 500)), ''), auth.uid());
    end if;
  end if;

  if v_alone then
    select p.user_id, u.email, p.ville_nom, t.label as metier into r
    from public.projects p
    left join auth.users u on u.id = p.user_id
    left join public.trades t on t.code = p.trade_code
    where p.id = v.project_id;
    if r.email is not null then
      insert into public.tickets (type, user_id, project_id, chantier_id, contact_email, subject, message, due_at)
      values ('demande_sans_reponse', r.user_id, v.project_id, v.id, lower(r.email),
        left(format('Demande sans artisan : %s%s', coalesce(r.metier, 'projet'),
          coalesce(' à ' || r.ville_nom, '')), 150),
        -- Lu aussi par le client : des faits, sans le motif ni la consigne.
        left(format('%s a annulé après avoir accepté.', app.artisan_display_name(v.artisan_id)), 2000),
        now() + interval '1 day')
      returning id into v_ticket;
      insert into public.ticket_notes (ticket_id, author_id, body)
      values (v_ticket, null, left(concat_ws(E'\n',
        'Motif donné par l''artisan : ' || nullif(btrim(left(p_reason, 300)), ''),
        'Le client a reçu le lien pour choisir d''autres artisans ; proposer une sélection si besoin.'), 2000));
    end if;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION app.flag_new_artisans_to_support(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  v_count integer := 0;
  v_ticket uuid;
begin
  for r in
    select a.id, a.user_id, lower(u.email) as email, pr.phone, app.artisan_label(a.id) as nom,
      count(q.id)::int as demandes,
      count(q.id) filter (where q.status = 'acceptee')::int as acceptees,
      count(q.id) filter (where q.status = 'expiree')::int as expirees,
      (select count(*) from public.quotes d
       where d.artisan_id = a.id and d.sent_at >= p_now - interval '30 days')::int as devis
    from public.artisans a
    join auth.users u on u.id = a.user_id
    left join public.profiles pr on pr.user_id = a.user_id
    -- 6 et 30 : SUPPORT_ALERT_REQUESTS, SUPPORT_ALERT_DAYS (@menao/core).
    join public.requests q on q.artisan_id = a.id
      and q.created_at >= p_now - interval '30 days' and q.created_at <= p_now
      and q.status <> 'a_verifier'
    where a.status = 'valide'
      and u.email is not null
      and not exists (select 1 from public.quotes d where d.artisan_id = a.id and d.signed_at is not null)
      and not exists (
        select 1 from public.tickets t
        where t.type = 'accompagnement' and t.user_id = a.user_id
          and (t.status <> 'resolu' or t.created_at > p_now - interval '30 days')
      )
    group by a.id, a.user_id, u.email, pr.phone
    having count(q.id) >= 6
  loop
    -- Échéance de deux jours : appeler l'artisan tant que les demandes sont récentes.
    insert into public.tickets (type, user_id, contact_email, contact_phone, subject, message, due_at)
    values ('accompagnement', r.user_id, r.email, r.phone,
      left(format('Accompagnement : %s', r.nom), 150),
      left(format(
        '%s demandes reçues en 30 jours (%s acceptées, %s sans réponse), %s devis envoyés, aucun devis signé depuis l''inscription.',
        r.demandes, r.acceptees, r.expirees, r.devis), 2000),
      p_now + interval '2 days')
    returning id into v_ticket;
    insert into public.ticket_notes (ticket_id, author_id, body)
    values (v_ticket, null, 'L''appeler pour l''aider : profil, photos, prix, délai d''envoi des devis.');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$function$;

-- Dossiers déjà ouverts : le texte entier devient une note interne, le dossier garde les faits.
with anciens as (
  select t.id, t.message from public.tickets t
  where t.type in ('demande_sans_reponse', 'accompagnement')
    and t.message ~ '(Proposer d''autres artisans au client|proposer une sélection si besoin|L''appeler pour l''aider)'
), notes as (
  insert into public.ticket_notes (ticket_id, author_id, body)
  select a.id, null, left(a.message, 2000) from anciens a
  returning ticket_id
)
update public.tickets t
set message = regexp_replace(t.message,
  '( \(motif : .*|\. Le client a reçu le lien.*|\. Proposer d''autres artisans.*|\. L''appeler pour l''aider.*)$', '') || '.'
from notes n where n.ticket_id = t.id;
