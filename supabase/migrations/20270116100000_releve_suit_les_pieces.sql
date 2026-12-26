-- F-398 (ADR 0567) : le relevé suit les pièces.
--
-- Les ouvrages, les symboles, les contours et les tracés à la main portent le nom de leur pièce. Une
-- pièce renommée les perdait (contour disparu du plan, sol compté deux fois), et une surface corrigée
-- laissait l'ancienne quantité sur les ouvrages qui la reprennent. Ils suivent désormais.

/**
 * Reporte des pièces changées sur ce qui porte leur nom. `p_moves` : toutes les pièces d'avant,
 * [{from, area, to, newArea}] (`to` absent : pièce retirée). Deux pièces du même nom ne se
 * distinguent pas : on n'y touche pas.
 */
create or replace function app.follow_plan_rooms(p_tender uuid, p_moves jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_names jsonb;
begin
  with moves as (
    select m ->> 'from' as old_name, m ->> 'to' as new_name,
      (m ->> 'area')::integer as old_area, (m ->> 'newArea')::integer as new_area,
      count(*) over (partition by lower(btrim(m ->> 'from'))) as same
    from jsonb_array_elements(coalesce(p_moves, '[]'::jsonb)) m
  )
  update public.tender_works w
  set room = m.new_name,
    -- Quantité tirée de la surface de la pièce : elle prend la nouvelle. Une valeur écrite sur le
    -- plan ou saisie par l'artisan reste.
    quantity_milli = case
      when w.source = 'calcul' and w.kind = 'surface' and m.new_area >= 10
        and w.quantity_milli = round(m.old_area / 10.0) then round(m.new_area / 10.0)
      else w.quantity_milli end,
    detail = case when w.detail = 'Surface de la pièce : ' || m.old_name
      then 'Surface de la pièce : ' || m.new_name else w.detail end
  from moves m
  where w.tender_id = p_tender and m.same = 1 and m.new_name is not null
    and lower(btrim(w.room)) = lower(btrim(m.old_name))
    and (m.old_name, m.old_area) is distinct from (m.new_name, m.new_area);

  select jsonb_object_agg(old_key, new_name) into v_names
  from (
    select lower(btrim(m ->> 'from')) as old_key, min(m ->> 'to') as new_name, count(*) as same,
      bool_or((m ->> 'from') is distinct from (m ->> 'to')) as renamed
    from jsonb_array_elements(coalesce(p_moves, '[]'::jsonb)) m
    group by 1
  ) n
  where same = 1 and renamed and new_name is not null;
  if v_names is null then
    return;
  end if;

  update public.tenders t
  set plan_symbols = (
      select coalesce(jsonb_agg(case when v_names ? lower(btrim(s ->> 'room'))
        then jsonb_set(s, '{room}', v_names -> lower(btrim(s ->> 'room'))) else s end
        order by n), '[]'::jsonb)
      from jsonb_array_elements(t.plan_symbols) with ordinality x(s, n)
    ),
    plan_traces = (
      select coalesce(jsonb_agg(case when jsonb_typeof(p -> 'rooms') = 'array'
        then jsonb_set(p, '{rooms}', (
          select coalesce(jsonb_agg(case when v_names ? lower(btrim(r ->> 'name'))
            then jsonb_set(r, '{name}', v_names -> lower(btrim(r ->> 'name'))) else r end
            order by k), '[]'::jsonb)
          from jsonb_array_elements(p -> 'rooms') with ordinality y(r, k)
        )) else p end order by n), '[]'::jsonb)
      from jsonb_array_elements(t.plan_traces) with ordinality x(p, n)
    ),
    -- Surfaces tracées à la main : le contour corrigé porte aussi le nom de la pièce.
    plan_marks = (
      select coalesce(jsonb_agg(case when m ->> 'kind' = 'surface'
          and v_names ? lower(btrim(m ->> 'name'))
        then jsonb_set(m, '{name}', v_names -> lower(btrim(m ->> 'name'))) else m end
        order by n), '[]'::jsonb)
      from jsonb_array_elements(t.plan_marks) with ordinality x(m, n)
    )
  where t.id = p_tender;
end;
$$;
revoke all on function app.follow_plan_rooms(uuid, jsonb) from public, anon, authenticated;

/** Surface corrigée ailleurs (point vérifié, « Demander à MENAO ») : les ouvrages suivent aussi. */
create or replace function app.follow_plan_room_area()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.follow_plan_rooms(new.tender_id, (
    select jsonb_agg(jsonb_build_object('from', r.name, 'to', r.name,
      'area', case when r.id = new.id then old.area_cm2 else r.area_cm2 end,
      'newArea', r.area_cm2))
    from public.tender_rooms r
    where r.tender_id = new.tender_id
  ));
  return null;
end;
$$;
revoke all on function app.follow_plan_room_area() from public, anon, authenticated;

drop trigger if exists tender_rooms_follow_area on public.tender_rooms;
create trigger tender_rooms_follow_area
after update of area_cm2 on public.tender_rooms
for each row
when (old.area_cm2 is distinct from new.area_cm2)
execute function app.follow_plan_room_area();

-- Reprise de sa version en service ; seuls les noms et les surfaces d'avant sont ajoutés.
CREATE OR REPLACE FUNCTION public.artisan_save_plan_rooms(p_tender_id uuid, p_rooms jsonb, p_counts jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t public.tenders := app.my_plan_tender(p_tender_id);
  v_rows jsonb;
  v_moves jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
      'ord', r.ord, 'level', r.level, 'name', r.name, 'area', r.area_cm2,
      'perimeter', r.perimeter_mm, 'height', r.height_mm, 'wet', r.wet, 'habitable', r.habitable,
      'changed', o.id is null or (o.level, o.name, o.area_cm2, o.perimeter_mm, o.height_mm, o.wet,
        o.habitable) is distinct from (r.level, r.name, r.area_cm2, r.perimeter_mm, r.height_mm,
        r.wet, r.habitable),
      'source', o.source, 'file', o.file_index, 'page', o.page, 'uncertain', o.uncertain,
      'floor', o.floor, 'walls', o.walls, 'ceiling', o.ceiling, 'tile', o.tile_height_mm,
      'floorNote', o.floor_note, 'wallsNote', o.walls_note, 'ceilingNote', o.ceiling_note,
      -- Autre surface donnée par un plan ajouté : elle attend, sauf si l'artisan vient de trancher.
      'revision', case when o.area_cm2 is not distinct from r.area_cm2 then o.revision end
    ) order by r.ord), '[]'::jsonb)
  into v_rows
  from app.plan_rooms_rows(p_rooms) r
  left join public.tender_rooms o on o.id = r.room_id and o.tender_id = t.id;

  -- Avant de remplacer les pièces : leur nom et leur surface d'avant, face aux nouveaux.
  select coalesce(jsonb_agg(jsonb_build_object('from', o.name, 'area', o.area_cm2,
    'to', r.name, 'newArea', r.area_cm2)), '[]'::jsonb)
  into v_moves
  from public.tender_rooms o
  left join app.plan_rooms_rows(p_rooms) r on r.room_id = o.id
  where o.tender_id = t.id;

  delete from public.tender_rooms where tender_id = t.id;
  insert into public.tender_rooms (tender_id, position, level, name, area_cm2, perimeter_mm,
    height_mm, wet, habitable, source, file_index, page, uncertain, floor, walls, ceiling,
    tile_height_mm, floor_note, walls_note, ceiling_note, revision)
  select t.id, (v ->> 'ord')::smallint, v ->> 'level', v ->> 'name', (v ->> 'area')::integer,
    (v ->> 'perimeter')::integer, (v ->> 'height')::integer, (v ->> 'wet')::boolean,
    (v ->> 'habitable')::boolean,
    case when (v ->> 'changed')::boolean then 'saisi' else v ->> 'source' end,
    (v ->> 'file')::smallint, (v ->> 'page')::smallint,
    case when (v ->> 'changed')::boolean then false else (v ->> 'uncertain')::boolean end,
    v ->> 'floor', v ->> 'walls', v ->> 'ceiling', (v ->> 'tile')::integer,
    v ->> 'floorNote', v ->> 'wallsNote', v ->> 'ceilingNote', nullif(v -> 'revision', 'null'::jsonb)
  from jsonb_array_elements(v_rows) v;

  perform app.follow_plan_rooms(t.id, v_moves);

  update public.tenders
  set plan_counts = app.plan_counts(coalesce(p_counts, '{}'::jsonb))
  where id = t.id;
end;
$function$;
