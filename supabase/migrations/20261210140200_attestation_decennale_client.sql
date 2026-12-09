-- Attestation de décennale consultable par le client (F-269, ADR 0465, point P2-54 du test de A à
-- Z) : le particulier d'un chantier qui a reçu un devis de l'artisan lit, par URL signée de courte
-- durée, l'attestation décennale vérifiée de cet artisan (espace privé « artisan-documents »,
-- CLAUDE.md règle 8). Rien d'autre du dossier de l'artisan ne lui est ouvert (Kbis, RC Pro,
-- pièce d'identité restent au propriétaire, à l'équipe et à la vérification).
-- TODO(legal) : obligation de joindre l'attestation au devis et à la facture (art. L243-2 du Code
-- des assurances) à faire confirmer par l'avocat ; ici, elle est seulement consultable.

-- Vrai si le compte connecté est le client d'un chantier de l'artisan propriétaire de ce fichier,
-- avec un devis envoyé, et si le fichier est une attestation décennale vérifiée (ou remplacée
-- depuis par une plus récente).
create function app.client_can_read_decennale(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.artisan_documents d
    join public.chantiers c on c.artisan_id = d.artisan_id
    where d.storage_path = p_name
      and d.type = 'decennale'
      and d.status in ('valide', 'remplace')
      and c.particulier_id = (select auth.uid())
      and exists (
        select 1 from public.quotes q where q.chantier_id = c.id and q.status <> 'brouillon'
      )
  )
$$;
revoke execute on function app.client_can_read_decennale(text) from public, anon;
grant execute on function app.client_can_read_decennale(text) to authenticated;

create policy "artisan-documents : décennale lue par le client du chantier"
  on storage.objects for select to authenticated
  using (bucket_id = 'artisan-documents' and app.client_can_read_decennale(name));

-- Attestation à montrer au client d'un chantier : celle qui couvre la date de réception (sinon
-- aujourd'hui), à défaut la plus récente ; aucune ligne si le compte n'est pas le client du
-- chantier, si aucun devis ne lui a été envoyé ou si l'artisan n'a pas d'attestation vérifiée.
create function public.chantier_decennale_attestation(p_chantier_id uuid)
returns table (storage_path text, mime_type text)
language sql
stable
security definer
set search_path = ''
as $$
  with ch as (
    select c.id, c.artisan_id, coalesce((
      select e.created_at from public.chantier_events e
      where e.chantier_id = c.id and e.to_status = 'receptionne'
      order by e.created_at desc limit 1
    ), now())::date as on_day
    from public.chantiers c
    where c.id = p_chantier_id and c.particulier_id = (select auth.uid())
  )
  select d.storage_path, d.mime_type
  from ch c
  join public.artisan_documents d on d.artisan_id = c.artisan_id
  where d.type = 'decennale'
    and d.status in ('valide', 'remplace')
    and exists (
      select 1 from public.quotes q where q.chantier_id = c.id and q.status <> 'brouillon'
    )
  order by
    (coalesce(d.date_emission, '-infinity'::date) <= c.on_day
      and coalesce(d.date_fin, 'infinity'::date) >= c.on_day) desc,
    d.status = 'valide' desc,
    d.date_fin desc nulls last,
    d.created_at desc
  limit 1
$$;
revoke execute on function public.chantier_decennale_attestation(uuid) from public, anon;
grant execute on function public.chantier_decennale_attestation(uuid) to authenticated;
