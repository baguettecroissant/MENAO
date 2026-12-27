-- L'assistante sur le terrain (F-431, ADR 0599) : une dépense notée à la voix, une personne de
-- l'équipe mise sur un chantier. Les gestes déjà connus restent dans leurs deux fonctions, sous un
-- autre nom ; les nouvelles répondent d'abord, puis leur passent la main.
alter function app.assistant_run(text, jsonb) rename to assistant_run_first;
alter function app.assistant_undo(text, jsonb) rename to assistant_undo_first;

-- Équipe active d'un chantier.
create function app.chantier_team_ids(p_chantier_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(ca.user_id order by ca.user_id), '{}'::uuid[])
  from public.chantier_assignments ca
  join public.chantiers c on c.id = ca.chantier_id
  join public.artisan_members m
    on m.user_id = ca.user_id and m.artisan_id = c.artisan_id and m.suspended_at is null
  where ca.chantier_id = p_chantier_id
$$;
revoke execute on function app.chantier_team_ids(uuid) from public, anon, authenticated;

create function app.assistant_run(p_kind text, p_args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.assistant_artisan();
  v_chantier uuid := (p_args ->> 'chantier_id')::uuid;
  v_before uuid[];
  v_after uuid[];
begin
  case p_kind
    when 'depense' then
      -- L'argent est au patron seul (ADR 0466), une fois l'entreprise vérifiée.
      if v_artisan is null or app.my_pro_artisan_id() is distinct from v_artisan then
        raise exception 'Les dépenses sont au patron, une fois l''entreprise vérifiée'
          using errcode = '42501';
      end if;
      return jsonb_build_object('id',
        public.artisan_save_expense(null, (p_args -> 'depense') - 'origin', null));
    when 'equipe' then
      if app.my_manager_artisan_id() is null or not exists (
        select 1 from public.chantiers c
        where c.id = v_chantier and c.artisan_id = app.my_manager_artisan_id()
      ) then
        raise exception 'Chantier introuvable' using errcode = '42501';
      end if;
      v_before := app.chantier_team_ids(v_chantier);
      v_after := array(
        select distinct u from (
          select unnest(v_before)
          union all
          select x::uuid from jsonb_array_elements_text(p_args -> 'ajouter') x
        ) t (u)
        where not (p_args -> 'retirer') ? u::text
        order by u
      );
      perform public.set_chantier_team(v_chantier, v_after);
      return jsonb_build_object('avant', to_jsonb(v_before), 'apres', to_jsonb(v_after));
    else
      return app.assistant_run_first(p_kind, p_args);
  end case;
end;
$$;
revoke execute on function app.assistant_run(text, jsonb) from public, anon, authenticated;

create function app.assistant_undo(p_kind text, p_undo jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := (p_undo ->> 'id')::uuid;
  v_chantier uuid := (p_undo ->> 'chantier_id')::uuid;
begin
  case p_kind
    when 'depense' then
      -- Une pièce ajoutée depuis ne disparaît pas avec la dépense.
      if exists (
        select 1 from public.expenses e
        where e.id = v_id and e.artisan_id = app.my_pro_artisan_id() and e.document_path is not null
      ) then
        raise exception 'Une pièce est jointe à cette dépense : supprimez-la depuis sa page'
          using errcode = '22023';
      end if;
      delete from public.expenses e
      where e.id = v_id and e.artisan_id = app.my_pro_artisan_id();
    when 'equipe' then
      if to_jsonb(app.chantier_team_ids(v_chantier)) is distinct from p_undo -> 'apres' then
        raise exception 'L''équipe de ce chantier a changé depuis : corrigez-la dans sa page'
          using errcode = '22023';
      end if;
      perform public.set_chantier_team(v_chantier,
        array(select x::uuid from jsonb_array_elements_text(p_undo -> 'avant') x));
    else
      perform app.assistant_undo_first(p_kind, p_undo);
  end case;
end;
$$;
revoke execute on function app.assistant_undo(text, jsonb) from public, anon, authenticated;
