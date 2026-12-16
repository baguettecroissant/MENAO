-- Rentabilité du chantier (lot 115 B, F-301, ADR 0494) : pour chaque chantier dont un devis est
-- signé, le devis signé HT (avenants signés compris, plus-values et moins-values), les dépenses HT
-- rattachées et leur nombre, et les achats prévus au devis (coûts saisis dans quote_line_costs,
-- hors lignes de main d'œuvre et hors options ; null quand aucun n'est saisi). La marge et l'écart
-- sont calculés par @menao/core (chantierProfit).
--
-- Réservée au titulaire de la fiche (droit « argent », ADR 0466) : les dépenses et les coûts du devis
-- ne sont lisibles que par lui. Chef d'équipe, ouvrier, particulier, équipe MENAO : aucune ligne.
-- Aucune table ni colonne nouvelle.
create function public.artisan_chantier_profits(p_chantier_id uuid default null)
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
  order by q.signed_at desc nulls last
$$;
revoke execute on function public.artisan_chantier_profits(uuid) from public, anon;
grant execute on function public.artisan_chantier_profits(uuid) to authenticated;
