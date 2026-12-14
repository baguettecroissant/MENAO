-- Retouches de la signature sur place (lot 111 D, ADR 0484) : le document du devis porte
-- l'origine du chantier (« menao » ou « client »). Le PDF d'un devis pour un client de l'artisan
-- ne promet plus un règlement « en ligne via MENAO, par Stripe » : il peut payer autrement.
-- Seule nouveauté : 'origin' dans l'objet 'chantier' (reprise de 20261214120100_mon_client.sql).

create or replace function app.quote_live_document(p_quote_id uuid)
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
    'client', jsonb_build_object('first_name', coalesce(cp.first_name, cl.first_name),
      'last_name', coalesce(cp.last_name, cl.last_name))
      -- Client du carnet (lot 111 B) : entreprise, SIREN et adresse de facturation, si renseignés.
      || case when cl.id is not null then jsonb_strip_nulls(jsonb_build_object(
        'company', cl.company_name, 'siren', cl.siren, 'vat_number', cl.vat_number,
        'adresse', cl.adresse, 'code_postal', cl.code_postal, 'ville_nom', cl.ville_nom))
      else '{}'::jsonb end,
    'chantier', jsonb_build_object(
      'title', c.title,
      'adresse', c.adresse,
      'code_postal', c.code_postal,
      'ville_nom', c.ville_nom,
      'origin', c.origin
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
  left join public.clients cl on cl.id = c.client_id
  where q.id = p_quote_id
$function$;
