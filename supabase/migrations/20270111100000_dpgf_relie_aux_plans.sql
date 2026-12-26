-- DPGF et plans dans le même dossier (F-387, ADR 0556) : l'appel d'offres reçu avec un DPGF garde
-- le lien vers le relevé fait sur les plans du même projet. MENAO compare alors les quantités de
-- l'architecte à ce qui est mesuré. Un même relevé sert à plusieurs DPGF (un par lot).
alter table public.tenders
  add column plan_tender_id uuid references public.tenders (id) on delete set null;

create index tenders_plan_tender_idx on public.tenders (plan_tender_id)
  where plan_tender_id is not null;

comment on column public.tenders.plan_tender_id is
  'Relevé des plans du même projet (F-387) : un appel d''offres « plan » de la même entreprise.';

-- Relie un DPGF à un relevé de plans, ou retire le lien (p_plan_id absent).
create function public.artisan_link_tender_plans(p_tender_id uuid, p_plan_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tenders := app.my_tender(p_tender_id);
begin
  if t.source_kind is not distinct from 'plan' then
    raise exception 'Cet appel d''offres a déjà été créé depuis des plans.' using errcode = '22023';
  end if;
  if p_plan_id is not null then
    -- Même entreprise, et bien un relevé de plans : sinon une erreur.
    perform app.my_plan_tender(p_plan_id);
  end if;
  update public.tenders set plan_tender_id = p_plan_id where id = t.id;
end;
$$;
revoke execute on function public.artisan_link_tender_plans(uuid, uuid) from public, anon;
grant execute on function public.artisan_link_tender_plans(uuid, uuid) to authenticated;
