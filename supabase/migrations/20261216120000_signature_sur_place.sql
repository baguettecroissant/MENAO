-- F-289, lot 111 D (ADR 0484) : signature du devis sur place, sur le téléphone de l'artisan.
-- Le patron ouvre la signature pour son client (du carnet ou venu par MENAO) : le client relit,
-- coche les cases, puis signe chez le prestataire avec un code reçu par e-mail. Même enregistrement
-- que les autres signatures (webhook, record_quote_signature). Une signature par lien déjà ouverte
-- est abandonnée : la nouvelle la remplace.
-- Contrat conclu hors établissement avec un particulier : information et formulaire de
-- rétractation (case obligatoire, annexe du PDF signé, Edge Function signature-create).
-- TODO(legal) : délai de rétractation, travaux commencés pendant le délai (demande expresse,
-- L221-25), aucun paiement avant 7 jours (L221-10), client professionnel (L221-3) : à faire
-- valider par l'avocate.

create function public.artisan_start_onsite_signature(
  p_quote_id uuid,
  p_consents jsonb,
  p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_owned_artisan_id();
  q public.quotes;
  c public.chantiers;
  cl public.clients;
  r public.signature_requests;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_email text := lower(nullif(btrim(p_email), ''));
  v_retractation boolean;
  v_cases text[];
  v_consent text;
  v_signer jsonb;
begin
  if v_artisan is null then
    raise exception 'Réservé au responsable de l''entreprise' using errcode = '42501';
  end if;
  select * into q from public.quotes where id = p_quote_id and artisan_id = v_artisan for update;
  if not found then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  select * into c from public.chantiers where id = q.chantier_id;
  if q.status <> 'envoye' or c.status <> 'devis_envoye' then
    raise exception 'Ce devis ne peut plus être signé' using errcode = '22023';
  end if;
  if q.valid_until < v_today then
    raise exception 'Ce devis n''est plus valable : faites-en une nouvelle version' using errcode = '22023';
  end if;
  if c.origin = 'client' then
    select * into cl from public.clients where id = c.client_id for update;
  end if;
  -- Rétractation : particulier (du carnet ou de MENAO), pas un client professionnel.
  v_retractation := not (c.origin = 'client' and cl.kind = 'pro');
  v_cases := array['document', 'cgu_prestataire', 'echeancier']
    || case when c.origin = 'client' then array[]::text[] else array['cgu_menao'] end
    || case when v_retractation then array['retractation'] else array[]::text[] end;
  foreach v_consent in array v_cases loop
    if jsonb_typeof(p_consents -> v_consent) is distinct from 'boolean'
       or not (p_consents ->> v_consent)::boolean then
      raise exception 'Le client doit cocher toutes les cases pour signer' using errcode = '22023';
    end if;
  end loop;

  if c.origin = 'client' then
    if cl.email is null then
      if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
         or char_length(v_email) > 254 then
        raise exception 'Indiquez l''adresse e-mail du client : il y reçoit le code et le devis signé'
          using errcode = '22023';
      end if;
      update public.clients set email = v_email where id = cl.id returning * into cl;
    end if;
    v_signer := jsonb_build_object(
      'name', coalesce(nullif(btrim(concat_ws(' ', cl.first_name, cl.last_name)), ''), cl.company_name),
      'email', cl.email,
      'phone', cl.phone
    );
  else
    select jsonb_build_object(
        'name', nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
        'email', u.email,
        'phone', coalesce(rq.contact_phone, p.phone)
      ) into v_signer
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.requests rq on rq.id = c.request_id
    where u.id = c.particulier_id;
    if v_signer ->> 'email' is null then
      raise exception 'Ce client n''a pas d''adresse e-mail : envoyez-lui le devis' using errcode = '22023';
    end if;
  end if;

  -- La signature sur place remplace une signature déjà ouverte (lien ou espace client).
  update public.signature_requests set status = 'abandonnee'
  where quote_id = q.id and status = 'en_attente';
  insert into public.signature_requests (quote_id, consents)
  values (q.id, jsonb_build_object(
    'acceptees_le', now(),
    'cases', to_jsonb(v_cases),
    'versions', coalesce(p_consents -> 'versions', '{}'::jsonb),
    'echeancier', q.payment_schedule,
    'par', 'sur_place',
    'hors_etablissement', v_retractation,
    'ouverte_par', auth.uid()
  ))
  returning * into r;

  return jsonb_build_object(
    'request_id', r.id,
    'quote_id', q.id,
    'chantier_id', c.id,
    'valid_until', q.valid_until,
    'retractation', v_retractation,
    'signer', v_signer
  );
end;
$$;
revoke execute on function public.artisan_start_onsite_signature(uuid, jsonb, text) from public, anon;
grant execute on function public.artisan_start_onsite_signature(uuid, jsonb, text) to authenticated;
