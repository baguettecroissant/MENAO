-- F-305 : le refus d'un avenant par le client et son annulation par le patron sont inscrits au
-- journal du chantier (chantier_events, via transition_chantier, règle 6), comme l'envoi et la
-- signature (ADR 0488), sans changer l'état du chantier. Rien d'autre ne change : le refus
-- prévient toujours l'artisan, l'annulation abandonne toujours les signatures en attente.

-- ---------------------------------------------------------------------------------------------
-- Transitions « même statut ». Un avenant envoyé attend sa réponse même après la réception ou
-- pendant un litige : le refus et l'annulation sont journalisés dans tout état qui suit la
-- signature du devis.
-- ---------------------------------------------------------------------------------------------
insert into public.chantier_transitions (from_status, event, to_status)
select s, e, s
from unnest(array['devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines',
    'reserves_a_lever', 'receptionne', 'cloture', 'en_litige', 'annule']::public.chantier_status[]) s,
  unnest(array['avenant_refuse', 'avenant_annule']::public.chantier_event[]) e;

-- ---------------------------------------------------------------------------------------------
-- Annulation par le patron : inscrite au journal.
-- ---------------------------------------------------------------------------------------------
/** Avenant envoyé, pas encore signé : annulé (il garde son numéro), signatures abandonnées. */
create or replace function public.artisan_cancel_amendment(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := app.my_owned_artisan_id();
  a public.quote_amendments;
begin
  if v_owner is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into a from public.quote_amendments where id = p_id and artisan_id = v_owner for update;
  if not found then
    raise exception 'Avenant introuvable' using errcode = '42501';
  end if;
  if a.status <> 'envoye' then
    raise exception 'Seul un avenant envoyé et pas encore signé s''annule' using errcode = '22023';
  end if;
  update public.quote_amendments set status = 'annule', cancelled_at = now() where id = a.id;
  update public.signature_requests set status = 'abandonnee'
  where amendment_id = a.id and status = 'en_attente';
  perform public.transition_chantier(a.chantier_id, 'avenant_annule', jsonb_build_object(
    'amendment_id', a.id,
    'numero', format('Avenant n° %s', a.number),
    'quote_id', a.quote_id,
    'montant_ttc', a.total_ttc_cents));
end;
$$;
revoke execute on function public.artisan_cancel_amendment(uuid) from public, anon;
grant execute on function public.artisan_cancel_amendment(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Refus par le client (espace MENAO ou lien du devis) : inscrit au journal.
-- ---------------------------------------------------------------------------------------------
create or replace function app.refuse_amendment(p_id uuid, p_par text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.quote_amendments;
  c public.chantiers;
begin
  select * into a from public.quote_amendments where id = p_id for update;
  if a.status is distinct from 'envoye' then
    raise exception 'Cet avenant n''attend plus de réponse' using errcode = '22023';
  end if;
  update public.quote_amendments set status = 'refuse', refused_at = now() where id = a.id;
  update public.signature_requests set status = 'abandonnee'
  where amendment_id = a.id and status = 'en_attente';
  select * into c from public.chantiers where id = a.chantier_id;
  perform app.notify(ar.user_id, 'avenant_refuse'::public.notification_type,
    app.amendment_notification_data(a.id) || jsonb_build_object(
      'client', coalesce(cp.first_name, app.client_display_name(c.client_id)),
      'par', p_par))
  from public.artisans ar
  left join public.profiles cp on cp.user_id = c.particulier_id
  where ar.id = c.artisan_id;
  perform public.transition_chantier(a.chantier_id, 'avenant_refuse', jsonb_build_object(
    'amendment_id', a.id,
    'numero', format('Avenant n° %s', a.number),
    'quote_id', a.quote_id,
    'montant_ttc', a.total_ttc_cents,
    'par', p_par));
end;
$$;
revoke execute on function app.refuse_amendment(uuid, text) from public, anon, authenticated;
