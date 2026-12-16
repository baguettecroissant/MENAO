-- Lot 115 D (F-303, ADR 0496) : échéances fournisseurs dans le récapitulatif du soir. Décisions de
-- l'utilisateur du 16/12/2026 :
-- - les dépenses non payées du PATRON SEUL entrent dans son récapitulatif (jamais celui du chef
--   d'équipe, ADR 0466), sans notification à part ;
-- - « à payer cette semaine » (échéance d'aujourd'hui à dans 7 jours) et « en retard » (échéance
--   passée) : fournisseur, montant TTC, jour ; plus le nombre de pièces « À vérifier » (ADR 0495),
--   qui ne sont pas des dépenses et ne sont donc jamais listées ;
-- - rien si rien n'est dû : aucune clé ajoutée à la notification, et les conditions d'envoi du
--   récapitulatif ne changent pas (une échéance seule n'en déclenche pas).
-- Le tri et la phrase sont dans packages/core (recap-dues.ts). Aucune table, aucune énumération.

-- ---------------------------------------------------------------------------------------------
-- 1. Ce que l'entreprise doit à ses fournisseurs, au jour donné (heure de Paris)
-- ---------------------------------------------------------------------------------------------
-- Dépenses non payées dont l'échéance est passée ou tombe dans les 7 jours. Au plus 12 lignes par
-- groupe (les plus anciennes en retard, les plus proches à payer) ; les totaux comptent tout.
-- Sans fournisseur, le titre de la dépense. Objet vide quand rien n'est dû et que rien n'attend.
create function app.recap_dues(p_artisan_id uuid, p_today date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with dues as (
    select coalesce(e.supplier_name, e.title) as fournisseur, e.total_ttc_cents, e.due_on,
           (e.due_on < p_today) as retard
    from public.expenses e
    where e.artisan_id = p_artisan_id and e.paid_on is null and e.due_on is not null
      and e.due_on <= p_today + 7
  ), ranked as (
    select d.fournisseur, d.total_ttc_cents, d.due_on,
           row_number() over (partition by d.retard order by d.due_on, d.fournisseur) as rang
    from dues d
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'echeances', (
      select jsonb_agg(jsonb_build_object(
        'fournisseur', r.fournisseur,
        'montant_cents', r.total_ttc_cents,
        'echeance', to_char(r.due_on, 'YYYY-MM-DD')
      ) order by r.due_on, r.fournisseur)
      from ranked r where r.rang <= 12
    ),
    'echeances_semaine', (select nullif(count(*), 0)::int from dues d where not d.retard),
    'echeances_retard', (select nullif(count(*), 0)::int from dues d where d.retard),
    -- Pièces « À vérifier » : seulement leur nombre.
    'a_verifier', (
      select nullif(count(*), 0)::int from public.expense_pieces p where p.artisan_id = p_artisan_id
    )
  ))
$$;
revoke execute on function app.recap_dues(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Envoi : les échéances rejoignent la notification du patron, et de lui seul
-- ---------------------------------------------------------------------------------------------
-- app.enqueue_recaps a déjà été retouchée (ADR 0466) : on complète sa définition en place. Les
-- conditions d'envoi (rien si le lendemain est vide, une seule fois) ne sont pas touchées.
do $do$
declare
  v_def text;
  v_declare text := 'v_calls integer;';
  v_notify text := 'perform app.notify(r.user_id, v_type, v_pending || jsonb_build_object(';
begin
  v_def := pg_catalog.pg_get_functiondef('app.enqueue_recaps(timestamp with time zone)'::regprocedure);
  if pg_catalog.strpos(v_def, v_declare) = 0 or pg_catalog.strpos(v_def, v_notify) = 0
     or pg_catalog.strpos(v_def, 'v_dues') > 0 then
    raise exception 'enqueue_recaps : ligne de repère introuvable';
  end if;
  v_def := pg_catalog.replace(v_def, v_declare, v_declare || '
  v_dues jsonb;');
  v_def := pg_catalog.replace(v_def, v_notify, '-- Échéances fournisseurs (ADR 0496) : l''argent reste au patron (ADR 0466).
    v_dues := ''{}''::jsonb;
    if exists (select 1 from public.artisans a3 where a3.id = r.artisan_id and a3.user_id = r.user_id) then
      v_dues := app.recap_dues(r.artisan_id, v_today);
    end if;
    perform app.notify(r.user_id, v_type, v_pending || v_dues || jsonb_build_object(');
  execute v_def;
end;
$do$;
