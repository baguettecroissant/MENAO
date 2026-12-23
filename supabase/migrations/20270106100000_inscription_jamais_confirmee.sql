-- F-345 (ADR 0529) : une adresse e-mail mal tapée ne bloque plus l'entreprise à l'inscription.
--
-- Cas réel du 23 décembre 2026 : l'artisan se trompe d'adresse en créant son compte. Le code part
-- ailleurs ; il revient en arrière, corrige, et le parcours répond « Cette entreprise a déjà un
-- compte MENAO » : le SIRET restait attaché au premier compte, que personne ne confirmera jamais.
--
-- Désormais, seul un compte dont l'adresse a été confirmée tient une entreprise. Un compte jamais
-- confirmé s'efface dès que son SIRET est repris, par une nouvelle inscription (e-mail, Google ou
-- Apple) ou à l'étape « Entreprise » d'un dossier.

-- Compte jamais confirmé : créé par e-mail, adresse jamais confirmée, jamais connecté, jamais
-- invité par l'équipe. Il ne contient que ce qui a été tapé à l'inscription.
create function app.never_confirmed_account(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = p_user
      and u.email_confirmed_at is null
      and u.phone_confirmed_at is null
      and u.last_sign_in_at is null
      and u.invited_at is null
      and not u.is_anonymous
      and u.raw_app_meta_data ->> 'role' in ('particulier', 'artisan_en_attente')
      and not exists (
        select 1 from public.artisans a where a.user_id = u.id and a.status <> 'brouillon'
      )
  )
$$;
revoke execute on function app.never_confirmed_account(uuid) from public, anon, authenticated;

-- SIRET tenu par un vrai compte (adresse confirmée, ou déjà utilisé).
create function app.siret_in_use(p_siret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.artisans a
    where a.siret = p_siret and not app.never_confirmed_account(a.user_id)
  )
$$;
revoke execute on function app.siret_in_use(text) from public, anon, authenticated;

-- Un SIRET repris : le compte jamais confirmé qui le portait est effacé avec sa fiche (cascade).
-- Un seul endroit pour toutes les façons d'enregistrer un SIRET.
create function app.release_never_confirmed_siret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.siret is distinct from old.siret then
    delete from auth.users u
    using public.artisans a
    where a.siret = new.siret and a.id <> new.id and u.id = a.user_id
      and app.never_confirmed_account(u.id);
  end if;
  return new;
end;
$$;
revoke execute on function app.release_never_confirmed_siret() from public, anon, authenticated;
create trigger artisans_release_never_confirmed_siret
  before insert or update of siret on public.artisans
  for each row when (new.siret is not null)
  execute function app.release_never_confirmed_siret();

-- « Cette entreprise a déjà un compte MENAO » (ADR 0175) : un compte jamais confirmé ne compte plus.
create or replace function public.siret_registered(p_siret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app.is_valid_siret(p_siret), false) and app.siret_in_use(p_siret)
$$;

-- Même adresse, saisie corrigée (mot de passe, entreprise, métiers…) : Supabase garderait le premier
-- compte jamais confirmé et ignorerait la nouvelle saisie. Il est effacé juste avant la nouvelle
-- création : la dernière saisie compte.
--   - Tant que son code est valable (une heure), seul celui qui connaît le mot de passe déjà tapé
--     peut l'effacer : sinon, n'importe qui remplacerait l'inscription en cours d'un autre par la
--     sienne, avec son propre mot de passe, juste avant que le code ne soit saisi.
--   - Pas plus d'une fois par minute et par adresse, comme l'envoi du code.
-- Aucune réponse : rien n'est dit de l'existence d'un compte.
create function public.restart_signup(p_email text, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_hash text;
  v_sent timestamptz;
begin
  select u.id, u.encrypted_password, coalesce(u.confirmation_sent_at, u.created_at)
  into v_user, v_hash, v_sent
  from auth.users u
  where u.email = lower(btrim(p_email)) and not u.is_sso_user;

  if v_user is null or v_sent > now() - interval '1 minute' or not app.never_confirmed_account(v_user) then
    return;
  end if;
  if v_sent > now() - interval '1 hour' then
    if v_hash is null or v_hash not like '$2%' or p_password is null
       or not public.consume_rate_limit('restart-signup:' || v_user, 10, 3600)
       or extensions.crypt(p_password, v_hash) <> v_hash then
      return;
    end if;
  end if;
  delete from auth.users u where u.id = v_user;
end;
$$;
revoke execute on function public.restart_signup(text, text) from public;
grant execute on function public.restart_signup(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Mêmes fonctions qu'avant : seul le contrôle du SIRET change (app.siret_in_use).
-- ---------------------------------------------------------------------------

-- Création du compte par e-mail (ADR 0110).
create or replace function app.after_auth_user_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  phone text := meta ->> 'phone';
  v_siret text := meta ->> 'siret';
  v_role public.app_role := (new.raw_app_meta_data ->> 'role')::public.app_role;
  v_full text := btrim(coalesce(meta ->> 'full_name', meta ->> 'name', ''));
  v_first text := coalesce(nullif(btrim(meta ->> 'first_name'), ''), nullif(btrim(meta ->> 'given_name'), ''));
  v_last text := coalesce(nullif(btrim(meta ->> 'last_name'), ''), nullif(btrim(meta ->> 'family_name'), ''));
  v_artisan uuid;
begin
  if v_first is null and v_last is null and v_full <> '' and v_full !~ '@' then
    v_first := split_part(v_full, ' ', 1);
    v_last := nullif(btrim(substr(v_full, char_length(v_first) + 1)), '');
  end if;

  insert into public.profiles (user_id, role, first_name, last_name, phone, marketing_opt_in)
  values (
    new.id,
    v_role,
    nullif(left(v_first, 100), ''),
    nullif(left(v_last, 100), ''),
    case when phone ~ '^\+[1-9][0-9]{7,14}$' then phone end,
    coalesce(meta -> 'marketing_opt_in' = 'true'::jsonb, false)
  );

  insert into public.legal_acceptances (user_id, document, version)
  select new.id, d.key::public.legal_document, left(btrim(d.value), 50)
  from jsonb_each_text(
    case when jsonb_typeof(meta -> 'legal') = 'object' then meta -> 'legal' else '{}'::jsonb end
  ) as d
  where d.key = any (enum_range(null::public.legal_document)::text[])
    and nullif(btrim(d.value), '') is not null;

  -- Fiche artisan en brouillon. Un SIRET invalide ou déjà utilisé n'est pas repris :
  -- l'artisan le saisira à l'étape « Entreprise ».
  if v_role = 'artisan_en_attente' then
    insert into public.artisans (user_id, siret)
    values (
      new.id,
      case
        when app.is_valid_siret(v_siret)
          and not app.siret_in_use(v_siret)
        then v_siret
      end
    )
    returning id into v_artisan;
    perform app.apply_artisan_signup(v_artisan, meta -> 'signup');
  end if;

  update auth.users
  set raw_user_meta_data = raw_user_meta_data
    - array['phone', 'marketing_opt_in', 'legal', 'siret', 'account_type', 'signup']
  where id = new.id
    and raw_user_meta_data ?| array['phone', 'marketing_opt_in', 'legal', 'siret', 'account_type', 'signup'];

  return null;
end;
$$;

-- Compte Google ou Apple finalisé en compte artisan (ADR 0110).
create or replace function public.complete_artisan_oauth_signup(
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_marketing_opt_in boolean,
  p_legal jsonb,
  p_siret text,
  p_signup jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_first text := btrim(coalesce(p_first_name, ''));
  v_last text := btrim(coalesce(p_last_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_siret text := regexp_replace(coalesce(p_siret, ''), '\s', '', 'g');
  v_artisan uuid;
begin
  if v_user is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Connexion requise' using errcode = '42501';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = v_user and u.raw_app_meta_data -> 'signup_pending' = 'true'::jsonb
  ) then
    raise exception 'Votre compte est déjà finalisé.' using errcode = '22023';
  end if;
  if (select u.raw_app_meta_data ->> 'role' from auth.users u where u.id = v_user) <> 'particulier'
     or exists (select 1 from public.artisans a where a.user_id = v_user) then
    raise exception 'Ce compte ne peut pas devenir un compte professionnel.' using errcode = '22023';
  end if;
  if char_length(v_first) not between 1 and 100 or char_length(v_last) not between 1 and 100 then
    raise exception 'Indiquez votre prénom et votre nom.' using errcode = '22023';
  end if;
  if v_phone is null or v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Le téléphone est obligatoire pour un compte professionnel.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_legal) is distinct from 'object'
     or nullif(btrim(p_legal ->> 'cgu'), '') is null
     or nullif(btrim(p_legal ->> 'confidentialite'), '') is null
     or nullif(btrim(p_legal ->> 'cgv_artisan'), '') is null then
    raise exception 'Acceptez les conditions d''utilisation, la politique de confidentialité et les conditions de vente artisans.'
      using errcode = '22023';
  end if;

  update public.profiles
  set first_name = left(v_first, 100), last_name = left(v_last, 100), phone = v_phone,
      marketing_opt_in = coalesce(p_marketing_opt_in, false)
  where user_id = v_user;

  insert into public.legal_acceptances (user_id, document, version)
  select v_user, d.key::public.legal_document, left(btrim(d.value), 50)
  from jsonb_each_text(p_legal) as d
  where d.key in ('cgu', 'confidentialite', 'cgv_artisan') and nullif(btrim(d.value), '') is not null
  on conflict (user_id, document, version) do nothing;

  -- Le rôle est recopié dans profiles par after_auth_user_role_update.
  update auth.users
  set raw_app_meta_data = (raw_app_meta_data - 'signup_pending') || '{"role":"artisan_en_attente"}'::jsonb
  where id = v_user;

  insert into public.artisans (user_id, siret)
  values (
    v_user,
    case
      when app.is_valid_siret(v_siret)
        and not app.siret_in_use(v_siret)
      then v_siret
    end
  )
  returning id into v_artisan;
  perform app.apply_artisan_signup(v_artisan, p_signup);
end;
$$;

-- Inscription préparée par un conseiller (ADR 0395).
create or replace function public.commercial_prepare_signup(
  p_siret text,
  p_company_name text,
  p_draft jsonb,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_phone text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.my_commercial_id();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_first text := nullif(btrim(coalesce(p_first_name, '')), '');
  v_last text := nullif(btrim(coalesce(p_last_name, '')), '');
  v_key text;
begin
  if v_me is null then
    raise exception 'Réservé aux commerciaux' using errcode = '42501';
  end if;
  if p_siret is null or p_siret !~ '^[0-9]{14}$' then
    raise exception 'SIRET invalide.' using errcode = '22023';
  end if;
  if app.siret_in_use(p_siret) then
    raise exception 'Cette entreprise est déjà inscrite sur MENAO.' using errcode = '22023';
  end if;
  if p_draft is null or jsonb_typeof(p_draft) <> 'object' or pg_column_size(p_draft) > 16384 then
    raise exception 'Préparation invalide.' using errcode = '22023';
  end if;
  if v_first is null or char_length(v_first) > 80 or char_length(v_last) > 80 then
    raise exception 'Prénom ou nom invalide.' using errcode = '22023';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'Adresse e-mail invalide.' using errcode = '22023';
  end if;
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Téléphone invalide : format international, par exemple +33612345678.' using errcode = '22023';
  end if;
  delete from public.prepared_signups ps
  where ps.commercial_id = v_me and ps.siret = p_siret and ps.converted_at is null;
  insert into public.prepared_signups
    (commercial_id, siret, company_name, draft, first_name, last_name, email, phone)
  values (v_me, p_siret, left(nullif(btrim(coalesce(p_company_name, '')), ''), 200), p_draft,
    v_first, v_last, v_email, p_phone)
  returning key into v_key;
  return v_key;
end;
$$;
