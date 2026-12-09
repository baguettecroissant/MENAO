-- Origine d'une dépense posée par le formulaire (F-269, ADR 0465, point 91 du test de A à Z) :
-- `p_expense ->> 'origin'` vaut « lecture_ia » quand la pièce a été lue par l'IA et a pré-rempli
-- la dépense, sinon « manuelle » (ou absent). À la modification, l'origine n'est jamais
-- rétrogradée (une dépense lue reste lue) ; « facture_electronique » ne vient jamais du formulaire.
-- Corps repris de 20261025102949_depenses.sql, avec les droits d'équipe de
-- 20261107150000_droits_equipe.sql (patron et chef d'équipe).
create or replace function public.artisan_save_expense(p_expense_id uuid, p_expense jsonb, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_artisan uuid := app.my_manager_pro_artisan_id();
  v_chantier uuid := nullif(p_expense ->> 'chantier_id', '')::uuid;
  v_read boolean := coalesce(p_expense ->> 'origin', '') = 'lecture_ia';
  v_id uuid;
  v_line jsonb;
  v_position smallint := 0;
begin
  if v_artisan is null then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  if v_chantier is not null and not exists (
    select 1 from public.chantiers c where c.id = v_chantier and c.artisan_id = v_artisan
  ) then
    raise exception 'chantier_inconnu' using errcode = '22023';
  end if;
  if p_lines is not null
    and (jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 100) then
    raise exception 'lignes_invalides' using errcode = '22023';
  end if;

  if p_expense_id is null then
    insert into public.expenses (
      artisan_id, chantier_id, title, supplier_name, reference, kind, category, issued_on, due_on,
      paid_on, total_ht_cents, total_tva_cents, notes, origin
    ) values (
      v_artisan,
      v_chantier,
      p_expense ->> 'title',
      nullif(p_expense ->> 'supplier_name', ''),
      nullif(p_expense ->> 'reference', ''),
      coalesce((p_expense ->> 'kind')::public.expense_kind, 'facture'),
      nullif(p_expense ->> 'category', '')::public.expense_category,
      (p_expense ->> 'issued_on')::date,
      nullif(p_expense ->> 'due_on', '')::date,
      nullif(p_expense ->> 'paid_on', '')::date,
      (p_expense ->> 'total_ht_cents')::bigint,
      (p_expense ->> 'total_tva_cents')::bigint,
      nullif(p_expense ->> 'notes', ''),
      (case when v_read then 'lecture_ia' else 'manuelle' end)::public.expense_origin
    )
    returning id into v_id;
  else
    update public.expenses e set
      chantier_id = v_chantier,
      title = p_expense ->> 'title',
      supplier_name = nullif(p_expense ->> 'supplier_name', ''),
      reference = nullif(p_expense ->> 'reference', ''),
      kind = coalesce((p_expense ->> 'kind')::public.expense_kind, 'facture'),
      category = nullif(p_expense ->> 'category', '')::public.expense_category,
      issued_on = (p_expense ->> 'issued_on')::date,
      due_on = nullif(p_expense ->> 'due_on', '')::date,
      paid_on = nullif(p_expense ->> 'paid_on', '')::date,
      total_ht_cents = (p_expense ->> 'total_ht_cents')::bigint,
      total_tva_cents = (p_expense ->> 'total_tva_cents')::bigint,
      notes = nullif(p_expense ->> 'notes', ''),
      origin = case
        when v_read and e.origin = 'manuelle' then 'lecture_ia'::public.expense_origin
        else e.origin
      end
    where e.id = p_expense_id and e.artisan_id = v_artisan
    returning e.id into v_id;
    if v_id is null then
      raise exception 'depense_inconnue' using errcode = 'P0002';
    end if;
  end if;

  if p_lines is not null then
    delete from public.expense_lines where expense_id = v_id;
    for v_line in select value from jsonb_array_elements(p_lines) loop
      v_position := v_position + 1;
      insert into public.expense_lines (
        expense_id, position, designation, reference, quantity_milli, unit, unit_price_ht_cents,
        total_ht_cents
      ) values (
        v_id,
        v_position,
        v_line ->> 'designation',
        nullif(v_line ->> 'reference', ''),
        (v_line ->> 'quantity_milli')::integer,
        nullif(v_line ->> 'unit', '')::public.quote_unit,
        (v_line ->> 'unit_price_ht_cents')::integer,
        (v_line ->> 'total_ht_cents')::bigint
      );
    end loop;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.artisan_save_expense(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.artisan_save_expense(uuid, jsonb, jsonb) to authenticated;
