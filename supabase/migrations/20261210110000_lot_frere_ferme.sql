-- Chantier à plusieurs métiers (ADR 0167) : quand le client signe le devis d'un artisan, les
-- demandes de ce même artisan encore en attente sur les autres métiers du chantier sont fermées
-- (P2-58 du test de A à Z, F-266, ADR 0462). Sans cela, le lot frère restait « Nouvelle » dans
-- l'onglet Demandes de l'artisan, puis expirait et prévenait le client d'une « demande sans réponse ».
-- Aucune notification : la demande est fermée en silence, le chantier signé la remplace.

create function app.close_sibling_lot_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.requests r
  set status = 'annulee',
    cancelled_at = now(),
    cancellation_comment = 'Devis signé avec le même artisan sur un autre métier du chantier.'
  from public.projects lot, public.projects signed
  where signed.id = new.project_id
    and lot.id = r.project_id
    and lot.id <> signed.id
    and coalesce(lot.parent_project_id, lot.id) = coalesce(signed.parent_project_id, signed.id)
    and r.artisan_id = new.artisan_id
    and r.status = 'envoyee';
  return null;
end;
$$;
revoke execute on function app.close_sibling_lot_requests() from public, anon, authenticated;

create trigger chantiers_close_sibling_lots after update of status on public.chantiers
  for each row when (new.status = 'devis_signe' and old.status is distinct from new.status)
  execute function app.close_sibling_lot_requests();

-- Rattrapage : demandes restées ouvertes alors qu'un devis du même artisan est déjà signé sur un
-- autre métier du chantier.
update public.requests r
set status = 'annulee',
  cancelled_at = now(),
  cancellation_comment = 'Devis signé avec le même artisan sur un autre métier du chantier.'
from public.projects lot, public.chantiers c, public.projects signed
where lot.id = r.project_id
  and c.artisan_id = r.artisan_id
  and signed.id = c.project_id
  and lot.id <> signed.id
  and coalesce(lot.parent_project_id, lot.id) = coalesce(signed.parent_project_id, signed.id)
  and c.status in ('devis_signe', 'acompte_paye', 'planifie', 'en_cours', 'travaux_termines',
    'reserves_a_lever', 'receptionne', 'cloture')
  and r.status = 'envoyee';
