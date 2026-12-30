-- Marge réelle par chantier selon la formule (F-301, ADR 0643) : le comparatif la réserve à Premium
-- et Ultimate, mais `artisan_chantier_profits` répondait à toutes les formules. Même droit que le
-- suivi des paiements (« comptable_avance », ADR 0237) : en Base ou sans formule en cours, aucune
-- ligne. Le site, l'appli et l'assistante lisent tous cette fonction.
--
-- Les dépenses elles-mêmes (saisie, tickets lus, rattachement au chantier) restent dans toutes les
-- formules : rien ne change pour `expenses`. Signature et droits d'exécution inchangés.
create or replace function public.artisan_chantier_profits(p_chantier_id uuid default null)
returns table (
  chantier_id uuid,
  signed_at timestamptz,
  signed_ht_cents bigint,
  expenses_ht_cents bigint,
  expense_count integer,
  planned_purchases_cents bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
    q.signed_at,
    (q.total_ht_cents + coalesce((
      select sum(a.total_ht_cents) from public.quote_amendments a
      where a.quote_id = q.id and a.status = 'signe'
    ), 0))::bigint,
    coalesce(e.total_ht_cents, 0)::bigint,
    coalesce(e.pieces, 0)::integer,
    -- Coût d'une ligne : coût unitaire × quantité (millièmes), arrondi comme lineCostCents.
    (
      select sum(round(k.unit_cost_cents::numeric * l.quantity_milli / 1000))::bigint
      from public.quote_line_costs k
      join public.quote_lines l on l.quote_id = k.quote_id and l.position = k.position
      where k.quote_id = q.id and k.unit_cost_cents is not null
        and l.type <> 'main_oeuvre' and not l.is_option
    )
  from public.chantiers c
  join lateral (
    select q2.id, q2.signed_at, q2.total_ht_cents from public.quotes q2
    where q2.chantier_id = c.id and q2.status = 'signe'
    order by q2.version desc
    limit 1
  ) q on true
  left join lateral (
    select sum(x.total_ht_cents) as total_ht_cents, count(*) as pieces
    from public.expenses x
    where x.chantier_id = c.id and x.artisan_id = c.artisan_id
  ) e on true
  where c.artisan_id = app.my_owned_artisan_id()
    and c.status <> 'annule'
    and (p_chantier_id is null or c.id = p_chantier_id)
    -- Formule : lue une seule fois pour toute la requête.
    and (select coalesce(
      (app.artisan_agents(app.my_owned_artisan_id()) -> 'agents' ->> 'comptable_avance')::boolean, false))
  order by q.signed_at desc nulls last
$$;
