-- Comptes de démonstration des commerciaux (F-478, ADR 0639) : après la remise à neuf de la nuit, les
-- membres d'équipe fictifs restaient « particulier » et leur espace artisan ne s'ouvrait plus.
-- Fonction reprise telle qu'en service, avec une étape de plus. Droits inchangés.
CREATE OR REPLACE FUNCTION app.reset_sales_demo(p_aujourdhui date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_jour date := coalesce(p_aujourdhui, (now() at time zone 'Europe/Paris')::date);
  v_artisans uuid[];
  v_users uuid[];
  v_reference date;
  v_colonnes text;
  v_total integer := 0;
  r record;
begin
  select array_agg(c.artisan_id), min(c.jour_reference) into v_artisans, v_reference
  from app.demo_vente_comptes c;
  if v_artisans is null or not exists (select 1 from app.demo_vente_lignes) then
    return 0;
  end if;
  perform set_config('timezone', 'Europe/Paris', true);

  select array_agg((l.ligne ->> 'id')::uuid) into v_users
  from app.demo_vente_lignes l where l.table_nom = 'auth.users';
  -- Garde-fou : jamais une fiche qui ne soit pas un compte de démonstration.
  if exists (
    select 1 from public.artisans a
    where a.id = any (v_artisans) and not app.is_sales_demo(a.user_id)
  ) then
    raise exception 'Compte réel dans la copie de démonstration' using errcode = '42501';
  end if;

  -- Effacement en mode normal : les suppressions en cascade jouent. Les comptes eux-mêmes restent,
  -- pour ne déconnecter personne.
  delete from public.notifications n where n.user_id = any (v_users);
  delete from public.invoice_payments p using public.invoices i
    where p.invoice_id = i.id and i.artisan_id = any (v_artisans);
  delete from public.expenses e where e.artisan_id = any (v_artisans);
  delete from public.chantiers c where c.artisan_id = any (v_artisans);
  delete from public.projects p where p.user_id = any (v_users);
  delete from public.clients c where c.artisan_id = any (v_artisans);
  delete from public.artisan_works w where w.artisan_id = any (v_artisans);
  delete from public.artisans a where a.id = any (v_artisans);
  delete from public.profiles p where p.user_id = any (v_users);

  -- Repose de la copie sans déclencheur : aucun calcul rejoué, aucune notification.
  set local session_replication_role = replica;
  for r in
    select l.table_nom, l.ligne, app.demo_recaler(l.ligne, v_reference, v_jour) as recalee
    from app.demo_vente_lignes l order by l.id
  loop
    -- Colonnes de la copie qui existent encore ; une colonne ajoutée depuis garde sa valeur par défaut.
    select string_agg(format('%I', a.attname), ', ' order by a.attnum) into v_colonnes
    from pg_catalog.pg_attribute a
    where a.attrelid = r.table_nom::regclass and a.attnum > 0 and not a.attisdropped
      and a.attgenerated = '' and r.ligne ? a.attname::text;
    execute format(
      'insert into %1$s (%2$s) overriding system value select %2$s from jsonb_populate_record(null::%1$s, $1) on conflict do nothing',
      r.table_nom::regclass, v_colonnes) using r.recalee;
    v_total := v_total + 1;
  end loop;

  -- Adresse et mot de passe d'origine : un essai en rendez-vous ne bloque pas l'équipe.
  update auth.users u
  set email = c.email, email_change = '', phone = null,
    encrypted_password = coalesce(c.mot_de_passe_hash, u.encrypted_password)
  from app.demo_vente_comptes c where c.user_id = u.id;
  -- Effacer l'équipe a rendu ses membres « particulier » (after_team_member_delete) : l'équipe est
  -- reposée, leur rôle aussi.
  update auth.users u
  set raw_app_meta_data = u.raw_app_meta_data || '{"role": "artisan"}'::jsonb
  from public.artisan_members m
  where m.user_id = u.id and m.artisan_id = any (v_artisans)
    and app.is_sales_demo(u.id) and u.raw_app_meta_data ->> 'role' = 'particulier';
  update app.demo_vente_comptes set remis_a_neuf_le = now();
  set local session_replication_role = origin;
  return v_total;
end;
$function$;
