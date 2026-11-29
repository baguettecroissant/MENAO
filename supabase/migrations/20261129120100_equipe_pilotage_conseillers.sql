-- F-199 (lot 88, ADR 0399) : équipe et pilotage des conseillers.
--
-- Contacts chauds confiés au conseiller du secteur (inscription commencée sans conseiller, artisan
-- venu de nos publicités, demande « Être rappelé ») : réservés 48 h au secteur, gardés 7 jours par
-- celui qui les prend. Un artisan venu de la pub rapporte la prime « venu de nos publicités »
-- (prime_validation_pub_centimes) à la place de celle de validation. Annonces MENAO, défis d'équipe
-- sans quota, et pour les admins l'entonnoir par conseiller et la couverture des communes.

-- ---------------------------------------------------------------------------------------------
-- Rattachement : par le code du conseiller, par un contact chaud, ou par un contact de la pub
-- ---------------------------------------------------------------------------------------------
alter table public.commercial_attributions
  add column via text not null default 'code' check (via in ('code', 'contact', 'pub'));

-- Prime de validation d'un artisan venu de la pub : le montant « venu de nos publicités » (nul tant
-- qu'il n'est pas fixé : la prime attend, règle 15). Complétée en place, jamais recopiée.
do $$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('app.validate_commercial_bonuses()'::regprocedure);
  v_new := replace(v_def,
    'v_amount := v_settings.prime_validation_centimes;',
    'v_amount := case when exists (select 1 from public.commercial_attributions ca
          where ca.artisan_id = r.artisan_id and ca.via = ''pub'')
        then v_settings.prime_validation_pub_centimes else v_settings.prime_validation_centimes end;');
  if v_new = v_def then
    raise exception 'validate_commercial_bonuses : montant de validation introuvable';
  end if;
  execute v_new;
end;
$$;

create or replace function app.commercial_bonus_expected_cents(p_bonus public.commercial_bonuses)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_bonus.amount_cents,
    case p_bonus.kind
      when 'validation' then (
        select case when exists (select 1 from public.commercial_attributions ca
            where ca.artisan_id = p_bonus.artisan_id and ca.via = 'pub')
          then s.prime_validation_pub_centimes else s.prime_validation_centimes end
        from public.commercial_bonus_settings s)
      else app.commercial_subscription_bonus_cents(
        (select sub.plan_code from public.subscriptions sub where sub.artisan_id = p_bonus.artisan_id))
    end)
$$;

create or replace function app.notification_category(p_type public.notification_type)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'chantier_nouveautes' then 'activite'
    when 'nouveaux_messages' then 'activite'
    when 'recommandation_partenaire' then 'activite'
    when 'avis_reponse' then 'activite'
    when 'filleul_valide' then 'activite'
    when 'synthese_mois' then 'activite'
    when 'conseiller_prime' then 'activite'
    when 'conseiller_contact' then 'activite'
    when 'conseiller_annonce' then 'activite'
    when 'rdv_rappel' then 'rappels'
    when 'avis_relance' then 'rappels'
    when 'levee_relance' then 'rappels'
    when 'acompte_relance' then 'rappels'
    when 'planning_relance' then 'rappels'
    when 'inscription_relance' then 'rappels'
    when 'parrainage_suggestion' then 'rappels'
    when 'devis_relance' then 'rappels'
    when 'demarrage_rappel' then 'rappels'
    when 'activation_relance' then 'rappels'
    when 'finalisation_relance' then 'rappels'
    when 'conseiller_semaine' then 'rappels'
    when 'conseiller_relance' then 'rappels'
    when 'conseiller_fin_essai' then 'rappels'
    when 'conseiller_lien' then 'rappels'
    else 'transactionnel'
  end
$$;

-- ---------------------------------------------------------------------------------------------
-- Contacts chauds
-- ---------------------------------------------------------------------------------------------
create table public.commercial_hot_contacts (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('inscription', 'pub', 'rappel')),
  artisan_id uuid unique references public.artisans (id) on delete cascade,
  ticket_id uuid unique references public.tickets (id) on delete cascade,
  company text check (char_length(company) <= 200),
  trade text check (char_length(trade) <= 100),
  postal_code text check (postal_code ~ '^[0-9]{5}$'),
  city text check (char_length(city) <= 100),
  first_name text check (char_length(first_name) <= 80),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (char_length(email) <= 254),
  -- Conseillers dont la zone couvre le code postal : 48 h rien qu'à eux.
  sector_commercials uuid[] not null default '{}',
  offered_at timestamptz not null default now(),
  claimed_by uuid references public.commercials (id) on delete set null,
  claimed_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  check ((source = 'rappel') = (ticket_id is not null)),
  check ((source = 'rappel') or artisan_id is not null),
  check ((claimed_by is null) = (claimed_at is null))
);
create index commercial_hot_contacts_open_idx on public.commercial_hot_contacts (offered_at) where done_at is null;
create index commercial_hot_contacts_claimed_idx on public.commercial_hot_contacts (claimed_by) where done_at is null;
alter table public.commercial_hot_contacts enable row level security;
revoke all on public.commercial_hot_contacts from anon, authenticated;
grant select on public.commercial_hot_contacts to authenticated;
-- Conseillers : par les fonctions seulement (coordonnées montrées à celui qui prend le contact).
create policy "commercial_hot_contacts : lecture par un admin"
  on public.commercial_hot_contacts for select to authenticated
  using ((select app.is_admin()));

-- Conseillers actifs dont la zone couvre ce code postal.
create function app.sector_commercials(p_postal text)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.id order by c.id), '{}')
  from public.commercials c
  where p_postal is not null and c.status = 'actif'
    and exists (select 1 from unnest(c.zone_codes_postaux) z where p_postal like z || '%')
$$;
revoke execute on function app.sector_commercials(text) from public, anon, authenticated;

-- Rattache un artisan au conseiller qui prend son contact ; faux s'il a déjà un conseiller.
create function app.attach_hot_artisan(p_artisan uuid, p_commercial uuid, p_via text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.commercial_attributions (commercial_id, artisan_id, via)
  values (p_commercial, p_artisan, p_via)
  on conflict do nothing;
  return exists (select 1 from public.commercial_attributions a
    where a.artisan_id = p_artisan and a.commercial_id = p_commercial);
end;
$$;
revoke execute on function app.attach_hot_artisan(uuid, uuid, text) from public, anon, authenticated;

-- Contact rendu (ou expiré) : de nouveau proposé ; le rattachement saute s'il n'a rien rapporté.
create function app.release_hot_contact(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.commercial_hot_contacts;
begin
  select * into v from public.commercial_hot_contacts where id = p_id for update;
  if v.claimed_by is null then
    return;
  end if;
  if v.artisan_id is not null then
    delete from public.commercial_attributions a
    where a.artisan_id = v.artisan_id and a.commercial_id = v.claimed_by and a.via in ('contact', 'pub')
      and not exists (select 1 from public.commercial_bonuses b where b.artisan_id = v.artisan_id);
  end if;
  update public.commercial_hot_contacts
  set claimed_by = null, claimed_at = null, offered_at = now(), sector_commercials = '{}'
  where id = p_id;
end;
$$;
revoke execute on function app.release_hot_contact(uuid) from public, anon, authenticated;

/*
 * Toutes les 15 minutes : nouveaux contacts chauds (inscription commencée sans conseiller depuis
 * 24 h, artisan venu de nos publicités, demande « Être rappelé »), contacts terminés (validé,
 * rattaché ailleurs, demande traitée), contacts gardés 7 jours sans suite rendus à l'équipe. Le
 * conseiller du secteur est prévenu de chaque nouveau contact. p_now : pour les tests.
 */
create function app.refresh_hot_contacts(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new integer := 0;
  v_row record;
begin
  -- Terminés.
  update public.commercial_hot_contacts h set done_at = p_now
  where h.done_at is null and (
    exists (select 1 from public.artisans a where a.id = h.artisan_id and a.status in ('valide', 'refuse', 'suspendu'))
    or exists (select 1 from public.commercial_attributions ca where ca.artisan_id = h.artisan_id
      and (h.claimed_by is null or ca.commercial_id <> h.claimed_by))
    or exists (select 1 from public.tickets t where t.id = h.ticket_id and t.status = 'resolu' and h.claimed_by is null)
  );
  -- Gardés 7 jours sans suite.
  for v_row in
    select id from public.commercial_hot_contacts
    where done_at is null and claimed_at < p_now - interval '7 days'
  loop
    perform app.release_hot_contact(v_row.id);
  end loop;

  -- Nouveaux : artisans (pub d'abord, puis inscription pas finie), demandes de rappel.
  for v_row in
    insert into public.commercial_hot_contacts
      (source, artisan_id, company, trade, postal_code, city, first_name, phone, email, sector_commercials, offered_at)
    select
      case when k.canal in ('meta', 'google') then 'pub' else 'inscription' end,
      a.id, coalesce(a.nom_commercial, a.raison_sociale),
      (select t.label from public.artisan_trades at2 join public.trades t on t.code = at2.trade_code
        where at2.artisan_id = a.id order by t.sort_order limit 1),
      a.adresse_code_postal, a.adresse_commune, pr.first_name, pr.phone, u.email,
      app.sector_commercials(a.adresse_code_postal), p_now
    from public.artisans a
    join auth.users u on u.id = a.user_id
    left join public.profiles pr on pr.user_id = a.user_id
    left join public.acquisition_code_attributions aca on aca.artisan_id = a.id
    left join public.acquisition_codes k on k.id = aca.code_id
    where a.status in ('brouillon', 'en_verification')
      and a.created_at >= p_now - interval '60 days'
      and not exists (select 1 from public.commercial_attributions ca where ca.artisan_id = a.id)
      and not exists (select 1 from public.commercial_hot_contacts h where h.artisan_id = a.id)
      and (k.canal in ('meta', 'google')
        or (a.status = 'brouillon' and a.created_at <= p_now - interval '24 hours'))
    returning id, company, source, sector_commercials
  loop
    v_new := v_new + 1;
    perform app.notify(c.user_id, 'conseiller_contact',
      jsonb_build_object('entreprise', v_row.company, 'source', v_row.source, 'contact_id', v_row.id))
    from public.commercials c where c.id = any (v_row.sector_commercials) and c.user_id is not null;
  end loop;
  insert into public.commercial_hot_contacts (source, ticket_id, first_name, trade, city, phone, email, offered_at)
  select 'rappel', t.id,
    left(nullif(btrim(substring(t.message from 'Prénom : ([^\n]+)')), ''), 80),
    left(nullif(btrim(substring(t.message from 'Métier : ([^\n]+)')), ''), 100),
    left(nullif(btrim(substring(t.message from 'Commune : ([^\n]+)')), ''), 100),
    t.contact_phone, t.contact_email, p_now
  from public.tickets t
  where t.type = 'rappel_pro' and t.status <> 'resolu' and t.created_at >= p_now - interval '14 days'
    and not exists (select 1 from public.commercial_hot_contacts h where h.ticket_id = t.id);
  return v_new;
end;
$$;
revoke execute on function app.refresh_hot_contacts(timestamptz) from public, anon, authenticated;
select cron.schedule('menao-contacts-chauds', '*/15 * * * *', 'select app.refresh_hot_contacts()');

-- Contacts chauds vus par le conseiller : les siens, ceux de son secteur, ceux libres. Coordonnées
-- seulement pour les siens.
create function public.commercial_hot_contacts()
returns table (
  id uuid,
  source text,
  company text,
  trade text,
  city text,
  offered_at timestamptz,
  state text,
  free_at timestamptz,
  in_sector boolean,
  first_name text,
  phone text,
  steps text[],
  claimed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  return query
  select h.id, h.source, coalesce(h.company, h.first_name), h.trade, h.city, h.offered_at,
    case
      when h.claimed_by = v_me then 'a_moi'
      when cardinality(h.sector_commercials) > 0 and not (v_me = any (h.sector_commercials))
        and h.offered_at > now() - interval '48 hours' then 'reserve_secteur'
      else 'libre'
    end,
    case when cardinality(h.sector_commercials) > 0 and not (v_me = any (h.sector_commercials))
      then h.offered_at + interval '48 hours' end,
    v_me = any (h.sector_commercials),
    case when h.claimed_by = v_me then h.first_name end,
    case when h.claimed_by = v_me then h.phone end,
    case when h.artisan_id is not null then
      case when a.status = 'brouillon' then app.onboarding_missing_steps(a.id)
        else app.activation_missing_steps(a.id) end
      else '{}'::text[] end,
    h.claimed_at
  from public.commercial_hot_contacts h
  left join public.artisans a on a.id = h.artisan_id
  where h.done_at is null and (h.claimed_by is null or h.claimed_by = v_me)
  order by (h.claimed_by = v_me) desc nulls last, (v_me = any (h.sector_commercials)) desc, h.offered_at desc
  limit 100;
end;
$$;
revoke execute on function public.commercial_hot_contacts() from public, anon;
grant execute on function public.commercial_hot_contacts() to authenticated;

create function public.commercial_claim_hot_contact(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v public.commercial_hot_contacts;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  select * into v from public.commercial_hot_contacts where id = p_id and done_at is null for update;
  if v.id is null then
    raise exception 'Contact introuvable.' using errcode = 'P0002';
  end if;
  if v.claimed_by is not null then
    if v.claimed_by = v_me then return; end if;
    raise exception 'Un autre conseiller s''en occupe déjà.' using errcode = '22023';
  end if;
  if cardinality(v.sector_commercials) > 0 and not (v_me = any (v.sector_commercials))
     and v.offered_at > now() - interval '48 hours' then
    raise exception 'Réservé au conseiller du secteur jusqu''au %.',
      to_char((v.offered_at + interval '48 hours') at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI')
      using errcode = '22023';
  end if;
  if v.artisan_id is not null
     and not app.attach_hot_artisan(v.artisan_id, v_me, case when v.source = 'pub' then 'pub' else 'contact' end) then
    update public.commercial_hot_contacts set done_at = now() where id = p_id;
    raise exception 'Cet artisan a déjà un conseiller.' using errcode = '22023';
  end if;
  update public.commercial_hot_contacts set claimed_by = v_me, claimed_at = now() where id = p_id;
end;
$$;
revoke execute on function public.commercial_claim_hot_contact(uuid) from public, anon;
grant execute on function public.commercial_claim_hot_contact(uuid) to authenticated;

create function public.commercial_release_hot_contact(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  if not exists (select 1 from public.commercial_hot_contacts h where h.id = p_id and h.claimed_by = v_me) then
    raise exception 'Contact introuvable.' using errcode = 'P0002';
  end if;
  perform app.release_hot_contact(p_id);
end;
$$;
revoke execute on function public.commercial_release_hot_contact(uuid) from public, anon;
grant execute on function public.commercial_release_hot_contact(uuid) to authenticated;

-- Back-office : contacts chauds ouverts et ceux du mois, avec qui les a.
create function public.admin_hot_contacts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  return jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id, 'source', h.source, 'company', coalesce(h.company, h.first_name), 'city', h.city,
        'offered_at', h.offered_at, 'claimed_by', c.nom, 'claimed_at', h.claimed_at,
        'sector', cardinality(h.sector_commercials) > 0, 'done_at', h.done_at
      ) order by h.done_at nulls first, h.offered_at desc)
      from (select * from public.commercial_hot_contacts
            where done_at is null or done_at > now() - interval '30 days'
            order by offered_at desc limit 60) h
      left join public.commercials c on c.id = h.claimed_by
    ), '[]'::jsonb),
    'month_total', (select count(*) from public.commercial_hot_contacts
      where created_at >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'),
    'month_claimed_48h', (select count(*) from public.commercial_hot_contacts
      where created_at >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
        and claimed_at <= offered_at + interval '48 hours')
  );
end;
$$;
revoke execute on function public.admin_hot_contacts() from public, anon;
grant execute on function public.admin_hot_contacts() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Annonces MENAO
-- ---------------------------------------------------------------------------------------------
create table public.commercial_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 3 and 1500),
  link_url text check (link_url ~ '^(/[^/]|https://)' and char_length(link_url) <= 300),
  link_label text check (char_length(link_label) between 1 and 60),
  important boolean not null default false,
  author_name text check (char_length(author_name) <= 80),
  created_by uuid references auth.users (id) on delete set null,
  published_at timestamptz not null default now(),
  check ((link_url is null) = (link_label is null))
);
create index commercial_announcements_created_by_idx on public.commercial_announcements (created_by);
create table public.commercial_announcement_reads (
  announcement_id uuid not null references public.commercial_announcements (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);
create index commercial_announcement_reads_user_idx on public.commercial_announcement_reads (user_id);
alter table public.commercial_announcements enable row level security;
alter table public.commercial_announcement_reads enable row level security;
revoke all on public.commercial_announcements, public.commercial_announcement_reads from anon, authenticated;
grant select on public.commercial_announcements, public.commercial_announcement_reads to authenticated;
create policy "commercial_announcements : lecture par les conseillers actifs et les admins"
  on public.commercial_announcements for select to authenticated
  using ((select app.my_commercial_id()) is not null or (select app.is_admin()));
create policy "commercial_announcement_reads : lecture de ses lectures"
  on public.commercial_announcement_reads for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_admin()));

create function public.admin_publish_announcement(
  p_title text,
  p_body text,
  p_link_url text default null,
  p_link_label text default null,
  p_important boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_url text := nullif(btrim(coalesce(p_link_url, '')), '');
  v_label text := nullif(btrim(coalesce(p_link_label, '')), '');
begin
  perform app.require_admin();
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 120
     or char_length(btrim(coalesce(p_body, ''))) not between 3 and 1500 then
    raise exception 'Titre (3 à 120 caractères) et texte (3 à 1 500) obligatoires.' using errcode = '22023';
  end if;
  if (v_url is null) <> (v_label is null) or (v_url is not null and v_url !~ '^(/[^/]|https://)') then
    raise exception 'Lien : une adresse (/… ou https://…) et son libellé, ou rien.' using errcode = '22023';
  end if;
  insert into public.commercial_announcements (title, body, link_url, link_label, important, author_name, created_by)
  values (btrim(p_title), btrim(p_body), v_url, v_label, coalesce(p_important, false),
    (select pr.first_name from public.profiles pr where pr.user_id = (select auth.uid())), (select auth.uid()))
  returning id into v_id;
  if coalesce(p_important, false) then
    perform app.notify(c.user_id, 'conseiller_annonce', jsonb_build_object('titre', btrim(p_title), 'annonce_id', v_id))
    from public.commercials c where c.status = 'actif' and c.user_id is not null;
  end if;
  perform app.audit('commercial.annonce', 'commercial_announcement', v_id, jsonb_build_object('importante', p_important));
  return v_id;
end;
$$;
revoke execute on function public.admin_publish_announcement(text, text, text, text, boolean) from public, anon;
grant execute on function public.admin_publish_announcement(text, text, text, text, boolean) to authenticated;

create function public.admin_delete_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  delete from public.commercial_announcements where id = p_id;
  perform app.audit('commercial.annonce_retiree', 'commercial_announcement', p_id, '{}'::jsonb);
end;
$$;
revoke execute on function public.admin_delete_announcement(uuid) from public, anon;
grant execute on function public.admin_delete_announcement(uuid) to authenticated;

create function public.commercial_read_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if app.my_commercial_id() is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  insert into public.commercial_announcement_reads (announcement_id, user_id)
  select a.id, (select auth.uid()) from public.commercial_announcements a where a.id = p_id
  on conflict do nothing;
end;
$$;
revoke execute on function public.commercial_read_announcement(uuid) from public, anon;
grant execute on function public.commercial_read_announcement(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Défis d'équipe : un objectif commun d'artisans validés, jamais individuel
-- ---------------------------------------------------------------------------------------------
create table public.commercial_challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  target int not null check (target between 1 and 10000),
  starts_on date not null,
  ends_on date not null,
  reward text check (char_length(reward) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check (starts_on <= ends_on)
);
create index commercial_challenges_created_by_idx on public.commercial_challenges (created_by);
alter table public.commercial_challenges enable row level security;
revoke all on public.commercial_challenges from anon, authenticated;
grant select on public.commercial_challenges to authenticated;
create policy "commercial_challenges : lecture par les conseillers actifs et les admins"
  on public.commercial_challenges for select to authenticated
  using ((select app.my_commercial_id()) is not null or (select app.is_admin()));

create function public.admin_create_challenge(
  p_title text, p_target int, p_starts_on date, p_ends_on date, p_reward text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform app.require_admin();
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 120 or p_target is null
     or p_target not between 1 and 10000 or p_starts_on is null or p_ends_on is null
     or p_starts_on > p_ends_on or char_length(coalesce(p_reward, '')) > 200 then
    raise exception 'Défi invalide : titre, objectif commun et dates obligatoires.' using errcode = '22023';
  end if;
  update public.commercial_challenges set ended_at = now() where ended_at is null;
  insert into public.commercial_challenges (title, target, starts_on, ends_on, reward, created_by)
  values (btrim(p_title), p_target, p_starts_on, p_ends_on, nullif(btrim(coalesce(p_reward, '')), ''), (select auth.uid()))
  returning id into v_id;
  perform app.audit('commercial.defi', 'commercial_challenge', v_id, jsonb_build_object('objectif', p_target));
  return v_id;
end;
$$;
revoke execute on function public.admin_create_challenge(text, int, date, date, text) from public, anon;
grant execute on function public.admin_create_challenge(text, int, date, date, text) to authenticated;

create function public.admin_end_challenge(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  update public.commercial_challenges set ended_at = coalesce(ended_at, now()) where id = p_id;
end;
$$;
revoke execute on function public.admin_end_challenge(uuid) from public, anon;
grant execute on function public.admin_end_challenge(uuid) to authenticated;

-- Le défi en cours (ou terminé depuis moins de 7 jours) : total et part de chacun, par ordre
-- alphabétique. Lisible par les conseillers actifs et les admins.
create function public.commercial_current_challenge()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.commercial_challenges;
  v_me uuid := app.my_commercial_id();
begin
  if v_me is null and not app.is_admin() then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  select * into v from public.commercial_challenges c
  where (c.ended_at is null or c.ended_at > now() - interval '7 days')
    and c.ends_on >= (now() at time zone 'Europe/Paris')::date - 7
  order by c.created_at desc limit 1;
  if v.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'id', v.id, 'title', v.title, 'target', v.target, 'starts_on', v.starts_on, 'ends_on', v.ends_on,
    'reward', v.reward, 'ended', v.ended_at is not null,
    'done', (select count(*) from app.launch_artisans() l where l.commercial_id is not null
      and (l.valide_le at time zone 'Europe/Paris')::date between v.starts_on and v.ends_on),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('nom', c.nom, 'me', c.id = v_me, 'valides', (
        select count(*) from app.launch_artisans() l where l.commercial_id = c.id
          and (l.valide_le at time zone 'Europe/Paris')::date between v.starts_on and v.ends_on))
        order by c.nom)
      from public.commercials c where c.status = 'actif'
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.commercial_current_challenge() from public, anon;
grant execute on function public.commercial_current_challenge() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Pilotage (admins) : entonnoir par conseiller, couverture des communes
-- ---------------------------------------------------------------------------------------------
create function public.admin_commercial_funnel(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Europe/Paris';
  v_to timestamptz := p_to::timestamp at time zone 'Europe/Paris';
begin
  perform app.require_admin();
  if p_from is null or p_to is null or p_from >= p_to then
    raise exception 'Période invalide.' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'commercial_id', c.id, 'nom', c.nom,
        'suivis', (select count(*) from public.prospect_follows f where f.commercial_id = c.id),
        'visites', (select count(*) from public.prospect_reports r where r.commercial_id = c.id
          and r.created_at >= v_from and r.created_at < v_to),
        'inscrits', (select count(*) from public.commercial_attributions a where a.commercial_id = c.id
          and a.created_at >= v_from and a.created_at < v_to),
        'valides', (select count(*) from app.launch_artisans() l where l.commercial_id = c.id
          and l.valide_le >= v_from and l.valide_le < v_to),
        'abonnes', (select count(*) from public.commercial_bonuses b where b.commercial_id = c.id
          and b.kind = 'abonnement' and b.status <> 'annulee' and b.created_at >= v_from and b.created_at < v_to),
        'bloques', (select count(*) from public.commercial_attributions a join public.artisans ar on ar.id = a.artisan_id
          where a.commercial_id = c.id and ar.status = 'brouillon' and ar.updated_at < now() - interval '7 days')
      ) order by c.nom)
      from public.commercials c where c.status = 'actif'
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.admin_commercial_funnel(date, date) from public, anon;
grant execute on function public.admin_commercial_funnel(date, date) to authenticated;

-- Par commune du département : artisans du fichier, suivis ou visités depuis 30 jours, position
-- moyenne et code postal le plus fréquent.
create function public.admin_prospect_coverage(p_departement text default '06')
returns table (commune text, code_postal text, total bigint, covered bigint, lat double precision, lon double precision)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  return query
  select p.commune, mode() within group (order by p.code_postal), count(*),
    count(*) filter (where exists (select 1 from public.prospect_follows f where f.prospect_id = p.id)
      or exists (select 1 from public.prospect_reports r where r.prospect_id = p.id
        and r.created_at > now() - interval '30 days')),
    avg(extensions.st_y(p.location::extensions.geometry)), avg(extensions.st_x(p.location::extensions.geometry))
  from public.prospects p
  where p.departement = p_departement and p.commune is not null and p.location is not null
  group by p.commune
  order by count(*) desc
  limit 300;
end;
$$;
revoke execute on function public.admin_prospect_coverage(text) from public, anon;
grant execute on function public.admin_prospect_coverage(text) to authenticated;

-- « Confier à un conseiller » : ajoute un code postal à sa zone.
create function public.admin_add_commercial_zone(p_commercial uuid, p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_admin();
  if p_code is null or p_code !~ '^[0-9]{2,5}$' then
    raise exception 'Code postal invalide.' using errcode = '22023';
  end if;
  update public.commercials set zone_codes_postaux =
    case when p_code = any (zone_codes_postaux) then zone_codes_postaux else zone_codes_postaux || p_code end
  where id = p_commercial and status = 'actif';
  if not found then
    raise exception 'Conseiller introuvable.' using errcode = 'P0002';
  end if;
  perform app.audit('commercial.zone_ajoutee', 'commercial', p_commercial, jsonb_build_object('code', p_code));
end;
$$;
revoke execute on function public.admin_add_commercial_zone(uuid, text) from public, anon;
grant execute on function public.admin_add_commercial_zone(uuid, text) to authenticated;

-- Annonces non lues et défi : lus par l'espace (annonces, avec l'état de lecture).
create function public.commercial_announcements()
returns table (id uuid, title text, body text, link_url text, link_label text, important boolean,
  author_name text, published_at timestamptz, read boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if app.my_commercial_id() is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  return query
  select a.id, a.title, a.body, a.link_url, a.link_label, a.important, a.author_name, a.published_at,
    exists (select 1 from public.commercial_announcement_reads r where r.announcement_id = a.id and r.user_id = (select auth.uid()))
  from public.commercial_announcements a
  order by a.published_at desc
  limit 30;
end;
$$;
revoke execute on function public.commercial_announcements() from public, anon;
grant execute on function public.commercial_announcements() to authenticated;
