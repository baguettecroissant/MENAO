-- Liste des métiers (F-272, ADR 0468) : 14 métiers au lieu de 15.
-- - Nouveau métier : étancheur.
-- - Fusions : le chauffagiste rejoint le plombier (« Plombier / chauffagiste »), le charpentier
--   rejoint le couvreur (« Couvreur / charpentier »). Le code le plus courant est gardé ; les
--   données de l'ancien code y sont reportées partout où un code métier est enregistré, puis
--   l'ancien code est désactivé (gardé pour les clés étrangères et l'historique).
-- - Nouveaux intitulés : « Plaquiste / staffeur », « Jardinier / paysagiste »,
--   « Menuisier / fermetures ».
-- Les intitulés au féminin et les domaines affichés sont dans packages/core (trade-title.ts,
-- client-space.ts) et apps/*/src/i18n/fr.ts.

-- ---------------------------------------------------------------------------
-- 1. Intitulés et nouveau métier
-- ---------------------------------------------------------------------------
update public.trades set label = 'Plombier / chauffagiste' where code = 'plombier';
update public.trades set label = 'Couvreur / charpentier' where code = 'couvreur';
update public.trades set label = 'Plaquiste / staffeur' where code = 'plaquiste';
update public.trades set label = 'Jardinier / paysagiste' where code = 'paysagiste';
update public.trades set label = 'Menuisier / fermetures' where code = 'menuisier';

insert into public.trades (code, label, sort_order) values ('etancheur', 'Étancheur', 115)
on conflict (code) do update set label = excluded.label, sort_order = excluded.sort_order,
  active = true;

insert into public.work_types (code, trade_code, label, sort_order) values
  ('etancheite-toit-terrasse', 'etancheur', 'Étanchéité de toit-terrasse', 10),
  ('etancheite-terrasse-balcon', 'etancheur', 'Étanchéité de terrasse ou de balcon', 20),
  ('etancheite-murs-enterres', 'etancheur', 'Étanchéité des fondations et murs enterrés', 30),
  ('etancheite-infiltrations', 'etancheur', 'Recherche et réparation d''infiltrations', 40),
  ('toiture-vegetalisee', 'etancheur', 'Toiture végétalisée', 50),
  ('staff-moulures', 'plaquiste', 'Staff et moulures', 30),
  ('volets-stores', 'menuisier', 'Volets, stores et portails', 40),
  ('entretien-jardin', 'paysagiste', 'Entretien de jardin', 30)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Report d'un ancien code métier sur le code gardé
-- ---------------------------------------------------------------------------

-- Tableau de codes : l'ancien remplacé par le nouveau, sans doublon, ordre gardé.
create function app.replace_trade_code(p_codes text[], p_old text, p_new text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(d.code order by d.ord), '{}')
  from (
    select distinct on (u.code) u.code, u.ord
    from unnest(array_replace(p_codes, p_old, p_new)) with ordinality as u (code, ord)
    order by u.code, u.ord
  ) d
$$;
revoke execute on function app.replace_trade_code(text[], text, text) from public, anon, authenticated;

-- Fusion d'un métier dans un autre : toutes les tables qui enregistrent un code métier. Réservée
-- aux migrations (et aux tests) : aucun rôle de l'application ne peut l'appeler.
create function app.merge_trade(p_old text, p_new text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_old = p_new
     or not exists (select 1 from public.trades where code = p_old)
     or not exists (select 1 from public.trades where code = p_new) then
    raise exception 'Fusion de métiers impossible : % vers %', p_old, p_new using errcode = '22023';
  end if;

  -- Types de travaux : rattachés au métier gardé, rangés après les siens.
  update public.work_types w
  set trade_code = p_new,
      sort_order = least(w.sort_order + coalesce(
        (select max(x.sort_order) from public.work_types x where x.trade_code = p_new), 0), 32767)
  where w.trade_code = p_old;

  -- Métiers des artisans : un artisan qui avait les deux n'en garde qu'un.
  update public.artisan_trades a set trade_code = p_new
  where a.trade_code = p_old
    and not exists (
      select 1 from public.artisan_trades b where b.artisan_id = a.artisan_id and b.trade_code = p_new
    );
  delete from public.artisan_trades where trade_code = p_old;
  update public.artisans set metier_principal = p_new where metier_principal = p_old;

  -- Décennale : métiers couverts selon l'artisan.
  update public.artisan_documents
  set covered_trades = app.replace_trade_code(covered_trades, p_old, p_new)
  where p_old = any (covered_trades);

  -- Projets et lots. Un lot qui ferait doublon avec un autre lot du même chantier garde l'ancien
  -- code (désactivé) : ses demandes et devis ne sont pas touchés.
  update public.projects p set trade_code = p_new
  where p.trade_code = p_old
    and not (p.parent_project_id is not null and exists (
      select 1 from public.projects s
      where s.parent_project_id = p.parent_project_id and s.trade_code = p_new
    ));
  update public.projects
  set lot_trades = app.replace_trade_code(lot_trades, p_old, p_new)
  where p_old = any (lot_trades);
  update public.projects
  set lot_dates = (lot_dates - p_old) || case
    when lot_dates ? p_new then '{}'::jsonb
    else jsonb_build_object(p_new, lot_dates -> p_old)
  end
  where lot_dates ? p_old;
  -- Lots proposés par l'analyse : [{ trade_code, work_type_codes }], sans doublon ni métier
  -- principal du projet.
  update public.projects p
  set suggested_lots = (
    select coalesce(jsonb_agg(l.lot order by l.ord), '[]'::jsonb)
    from (
      select distinct on (coalesce(c.code, c.ord::text)) c.ord,
        case when c.code is null then c.value
          else jsonb_set(c.value, '{trade_code}', to_jsonb(c.code)) end as lot
      from (
        select e.value, e.ord,
          case
            when jsonb_typeof(e.value) <> 'object' then null
            when e.value ->> 'trade_code' = p_old then p_new
            else e.value ->> 'trade_code'
          end as code
        from jsonb_array_elements(p.suggested_lots) with ordinality as e (value, ord)
      ) c
      where c.code is distinct from p.trade_code
      order by coalesce(c.code, c.ord::text), c.ord
    ) l
  )
  where p.suggested_lots @> jsonb_build_array(jsonb_build_object('trade_code', p_old));

  -- Invitations d'artisans, appels d'offres (DPGF), bibliothèque MENAO, publicités.
  update public.artisan_invitations set trade_code = p_new where trade_code = p_old;
  update public.tenders
  set plan_trades = app.replace_trade_code(plan_trades, p_old, p_new),
      plan_lots_idle = app.replace_trade_code(plan_lots_idle, p_old, p_new)
  where p_old = any (plan_trades) or p_old = any (plan_lots_idle);
  update public.tender_works set trade_code = p_new where trade_code = p_old;
  update public.menao_supplies set trade_code = p_new where trade_code = p_old;
  update public.menao_works w
  set trade_code = p_new,
      position = w.position + coalesce(
        (select max(x.position) from public.menao_works x where x.trade_code = p_new), 0)
  where w.trade_code = p_old;
  update public.ad_campaigns set trade_code = p_new where trade_code = p_old;

  -- Inscriptions préparées par un conseiller : brouillon du parcours (tradeCodes).
  update public.prepared_signups
  set draft = jsonb_set(draft, '{tradeCodes}', to_jsonb(app.replace_trade_code(
    array(select jsonb_array_elements_text(draft -> 'tradeCodes')), p_old, p_new)))
  where jsonb_typeof(draft -> 'tradeCodes') = 'array' and draft -> 'tradeCodes' ? p_old;

  update public.trades set active = false where code = p_old;
end;
$$;
revoke execute on function app.merge_trade(text, text) from public, anon, authenticated;

select app.merge_trade('chauffagiste', 'plombier');
select app.merge_trade('charpentier', 'couvreur');

-- Tournées des conseillers (codes APE, packages/core/src/commercial-tour.ts) : les chauffagistes
-- sont prospectés avec les plombiers.
update public.commercial_tours
set metiers = app.replace_trade_code(metiers, 'chauffagistes', 'plombiers')
where 'chauffagistes' = any (metiers);
