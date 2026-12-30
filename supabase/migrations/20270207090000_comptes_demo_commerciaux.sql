-- Comptes de démonstration des commerciaux (F-478, ADR 0639) : trois artisans fictifs, un par
-- formule, à montrer en rendez-vous sur menao.fr. Invisibles du public, aucun envoi réel, remis à
-- neuf chaque nuit à partir d'une copie de référence rangée en base (jamais dans le dépôt).
--
-- Marqueur « demo_vente » dans app_metadata (règle 7), distinct de « demo » (ADR 0456) : les
-- comptes d'examen des magasins et ceux des commerciaux ne se voient pas entre eux.

create or replace function app.is_sales_demo(p_user_id uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select coalesce(
    (select (u.raw_app_meta_data ->> 'demo_vente') = 'true' from auth.users u where u.id = p_user_id),
    false)
$$;
revoke all on function app.is_sales_demo(uuid) from public, anon, authenticated;
grant execute on function app.is_sales_demo(uuid) to service_role;

-- ------------------------------------------------------------------ copie de référence
create table app.demo_vente_comptes (
  user_id uuid primary key,
  artisan_id uuid not null unique,
  email text not null,
  -- Empreinte bcrypt du mot de passe choisi par l'équipe, reposée chaque nuit. Jamais en clair.
  mot_de_passe_hash text check (mot_de_passe_hash ~ '^\$2[aby]\$\d{2}\$.{53}$'),
  -- Jour auquel correspondent les dates de la copie (jour ouvré).
  jour_reference date not null check (extract(isodow from jour_reference) < 6),
  remis_a_neuf_le timestamptz
);
create table app.demo_vente_lignes (
  id bigint generated always as identity primary key,
  table_nom text not null check (table_nom ~ '^(public|auth)\.[a-z_]+$'),
  ligne jsonb not null
);
alter table app.demo_vente_comptes enable row level security;
alter table app.demo_vente_lignes enable row level security;
revoke all on app.demo_vente_comptes, app.demo_vente_lignes from public, anon, authenticated;

-- ------------------------------------------------------------------ dates recalées
-- Rang d'un jour ouvré (lundi à vendredi) ; samedi et dimanche comptent comme le vendredi.
create or replace function app.demo_rang_ouvre(p_jour date)
returns integer
language sql
immutable
set search_path = ''
as $$
  select ((p_jour - date '2001-01-01') / 7) * 5 + least((p_jour - date '2001-01-01') % 7, 4)
$$;

-- Même écart en jours ouvrés autour d'aujourd'hui qu'autour du jour de référence : un rendez-vous
-- ou un chantier ne tombe jamais un week-end.
create or replace function app.demo_date(p_jour date, p_reference date, p_aujourdhui date)
returns date
language sql
immutable
set search_path = ''
as $$
  select date '2001-01-01' + (r.n / 5) * 7 + r.n % 5
  from (select app.demo_rang_ouvre(p_jour) - app.demo_rang_ouvre(p_reference)
    + app.demo_rang_ouvre(p_aujourdhui) as n) r
$$;

-- Toutes les dates d'une ligne, y compris dans les documents JSON (devis, factures). Les heures
-- perdent leur décalage (+01:00) : elles sont relues à l'heure de Paris, été comme hiver.
create or replace function app.demo_recaler(p_ligne jsonb, p_reference date, p_aujourdhui date)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with source as (
    select regexp_replace(p_ligne::text,
      '(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?)\+0[12]:00', '\1', 'g') as texte
  ),
  morceaux as (
    select m.n, m.texte from source s,
      regexp_split_to_table(s.texte, '\d{4}-\d{2}-\d{2}(?=[T"])') with ordinality as m (texte, n)
  ),
  dates as (
    select d.n, d.trouve[1]::date as jour from source s,
      regexp_matches(s.texte, '(\d{4}-\d{2}-\d{2})(?=[T"])', 'g') with ordinality as d (trouve, n)
  )
  select string_agg(m.texte || coalesce(app.demo_date(d.jour, p_reference, p_aujourdhui)::text, ''),
    '' order by m.n)::jsonb
  from morceaux m left join dates d on d.n = m.n
$$;

-- ------------------------------------------------------------------ remise à neuf
create or replace function app.reset_sales_demo(p_aujourdhui date default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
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
  update app.demo_vente_comptes set remis_a_neuf_le = now();
  set local session_replication_role = origin;
  return v_total;
end;
$$;
revoke all on function app.reset_sales_demo(date) from public, anon, authenticated;
revoke all on function app.demo_rang_ouvre(date) from public, anon, authenticated;
revoke all on function app.demo_date(date, date, date) from public, anon, authenticated;
revoke all on function app.demo_recaler(jsonb, date, date) from public, anon, authenticated;

-- ------------------------------------------------------------------ rien ne part vraiment
-- E-mail, SMS et push d'un compte de démonstration, ou vers un client saisi pendant une
-- démonstration : la notification reste visible dans MENAO, l'envoi est classé « ignoré ».
create or replace function app.mute_sales_demo_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if app.is_sales_demo(new.user_id)
    or exists (
      select 1 from public.clients c join public.artisans a on a.id = c.artisan_id
      where c.id = new.client_id and app.is_sales_demo(a.user_id)
    )
    or (new.data ->> 'chantier_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and exists (
        select 1 from public.chantiers c join public.artisans a on a.id = c.artisan_id
        where c.id = (new.data ->> 'chantier_id')::uuid and app.is_sales_demo(a.user_id)
      ))
  then
    new.status := 'ignoree';
    new.push_status := null;
  end if;
  return new;
end;
$$;
revoke all on function app.mute_sales_demo_notification() from public, anon, authenticated;
-- « zz » : après notifications_push_status (les déclencheurs jouent par ordre alphabétique).
create trigger notifications_zz_demo_vente
  before insert on public.notifications
  for each row execute function app.mute_sales_demo_notification();

-- Rappels par SMS de la secrétaire (F-425).
create or replace function app.mute_sales_demo_sms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.artisans a where a.id = new.artisan_id and app.is_sales_demo(a.user_id)
  ) then
    new.status := 'echec';
  end if;
  return new;
end;
$$;
revoke all on function app.mute_sales_demo_sms() from public, anon, authenticated;
create trigger secretary_sms_zz_demo_vente
  before insert on public.secretary_sms
  for each row execute function app.mute_sales_demo_sms();

-- Dans son espace, l'artisan fictif se voit en ligne comme un vrai : pas de bandeau « Fiche masquée »
-- en plein rendez-vous. Sa fiche reste masquée du site public (app.artisan_is_visible inchangée).
do $$
declare
  v_avant text := pg_get_functiondef('public.pro_space_context(text,text)'::regprocedure);
  v_apres text;
begin
  v_apres := replace(v_avant, '''masque_public'', a.masque_public)',
    '''masque_public'', a.masque_public and not app.is_sales_demo(a.user_id))');
  if v_apres = v_avant then
    raise exception 'pro_space_context : passage introuvable';
  end if;
  execute v_apres;
end;
$$;

-- 5 h 40 à Paris l'hiver, après les purges de la nuit.
select cron.schedule('menao-demo-commerciaux', '40 4 * * *', 'select app.reset_sales_demo()');
