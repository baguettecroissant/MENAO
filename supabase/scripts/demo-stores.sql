-- Comptes de DÉMONSTRATION pour les examinateurs de Google Play et de l'App Store : un particulier
-- et un artisan fictifs, reliés entre eux (demande à traiter, visite à venir, devis à signer,
-- chantier en cours, chantier terminé et noté). Prévu pour la PRODUCTION : les examinateurs
-- utilisent l'application publiée.
--
-- Invisible du public : fiche artisan `masque_public`, non indexable, et `demo = true` dans
-- app_metadata des deux comptes (F-260, ADR 0456) : seuls ces deux comptes se voient. `compte_essai`
-- (F-192, ADR 0392) la sort des chiffres de lancement.
--
-- Jetons à remplacer dans une copie HORS du dépôt : __EMAIL_PARTICULIER__ et __EMAIL_ARTISAN__.
-- Aucun mot de passe ici : il est tiré au hasard à la création, puis choisi par l'équipe avec
-- « Mot de passe oublié ».
--
-- Rejouable : les comptes (et leur mot de passe) sont gardés, les données sont refaites avec des
-- dates fraîches. À rejouer juste avant chaque envoi à l'examen. Suppression : demo-stores-cleanup.sql.
-- Aucun envoi : « session_replication_role = replica » coupe les déclencheurs pour cette transaction,
-- et les notifications sont insérées déjà « envoyee ».

begin;

set local timezone = 'Europe/Paris';

create function pg_temp.t(d integer, hm text) returns timestamptz
language sql stable as $$ select date_trunc('day', now()) + make_interval(days => d) + hm::interval $$;
create function pg_temp.u(prefix text, n integer) returns uuid
language sql immutable as $$ select (prefix || '-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Données d'une exécution précédente (mode normal : les suppressions en cascade doivent jouer).
delete from public.notifications where user_id in (pg_temp.u('5e000000', 1), pg_temp.u('5e000000', 2));
delete from public.expenses where artisan_id = pg_temp.u('5e100000', 1);
delete from public.projects where user_id = pg_temp.u('5e000000', 1);

set local session_replication_role = replica;

-- ---------------------------------------------------------------- 1. comptes
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select '00000000-0000-0000-0000-000000000000', pg_temp.u('5e000000', x.n), 'authenticated', 'authenticated',
  x.email, extensions.crypt(gen_random_uuid()::text || gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
  jsonb_build_object('provider', 'email', 'providers', array['email'], 'role', x.role, 'demo', true),
  jsonb_build_object('first_name', x.first_name, 'last_name', x.last_name),
  pg_temp.t(-60, '10:00'), now(), '', '', '', '', '', '', '', ''
from (values (1, '__EMAIL_PARTICULIER__', 'particulier', 'Élise', 'Garnier'),
             (2, '__EMAIL_ARTISAN__', 'artisan', 'Thomas', 'Delmas')) as x (n, email, role, first_name, last_name)
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false), now(), now()
from auth.users u
where u.id in (pg_temp.u('5e000000', 1), pg_temp.u('5e000000', 2))
  and not exists (select 1 from auth.identities i where i.user_id = u.id);

-- Numéros 06 39 98 xx xx : réservés à la fiction par l'Arcep. E-mails automatiques coupés.
insert into public.profiles (user_id, role, first_name, last_name, phone, notification_preferences, created_at)
values
  (pg_temp.u('5e000000', 1), 'particulier', 'Élise', 'Garnier', '+33639980011',
   '{"email": {"activite": false, "rappels": false}, "recap": {"soir": false, "semaine": false}}', pg_temp.t(-60, '10:00')),
  (pg_temp.u('5e000000', 2), 'artisan', 'Thomas', 'Delmas', '+33639980012',
   '{"email": {"activite": false, "rappels": false}, "recap": {"soir": false, "semaine": false}}', pg_temp.t(-60, '10:00'))
on conflict (user_id) do nothing;

insert into public.client_logements (id, user_id, kind, adresse, code_postal, ville_nom, type, etage, ascenseur,
  surface_m2, pieces, annee_construction, chauffage, statut, created_at)
values (pg_temp.u('5ef00000', 1), pg_temp.u('5e000000', 1), 'principale', '12 allée des Exemples', '06000', 'Nice',
  'appartement', 3, true, 78, 4, 1968, 'electrique', 'proprietaire_occupant', pg_temp.t(-55, '19:30'))
on conflict do nothing;

-- ---------------------------------------------------------------- 2. artisan
insert into public.artisans (id, user_id, status, siret, raison_sociale, nom_commercial, forme_juridique_code,
  ape_code, ape_eligible, sirene_checked_at, sirene_active, sirene_partial, assujetti_tva, experience_years,
  adresse_ligne, adresse_code_postal, adresse_commune, adresse_code_insee,
  zone_mode, base_label, base_code_insee, base_location, radius_km, presentation, submitted_at,
  stripe_customer_id, stripe_account_id, connect_charges_enabled, connect_payouts_enabled, connect_details_submitted,
  rge_checked_at, planning_updated_at, masque_public, indexable, compte_essai, created_at)
values (pg_temp.u('5e100000', 1), pg_temp.u('5e000000', 2), 'valide', app.test_siret(),
  'ATELIER DELMAS DEMONSTRATION', 'Atelier Delmas', '5499', '43.22A', true, pg_temp.t(-58, '10:00'), true, false, true, 14,
  '14 CHEMIN DES EXEMPLES', '06000', 'NICE', '06088',
  'rayon', '14 chemin des Exemples 06000 Nice', '06088',
  extensions.st_setsrid(extensions.st_makepoint(7.2752, 43.7102), 4326)::extensions.geography, 25,
  'Plombier et carreleur à Nice : chauffe-eau, salles de bain, sanitaires et faïence. Chaque étape est expliquée et le chantier reste propre.',
  pg_temp.t(-59, '10:00'), 'cus_demo_stores_1', 'acct_demo_stores_1', true, true, true,
  now(), now(), true, false, true, pg_temp.t(-60, '10:00'))
on conflict (id) do nothing;
update public.artisans a
set slug = app.artisan_new_slug(a.id, a.nom_commercial, a.raison_sociale, a.sirene_partial, a.base_label)
where a.id = pg_temp.u('5e100000', 1) and a.slug is null;
update public.artisans set planning_updated_at = now() where id = pg_temp.u('5e100000', 1);

insert into public.artisan_trades (artisan_id, trade_code)
select pg_temp.u('5e100000', 1), c from unnest(array['plombier', 'carreleur']) as c on conflict do nothing;
insert into public.artisan_work_types (artisan_id, work_type_code)
select pg_temp.u('5e100000', 1), c
from unnest(array['chauffe-eau', 'sanitaires', 'recherche-fuite', 'carrelage-sol', 'faience']) as c on conflict do nothing;

insert into public.artisan_documents (id, artisan_id, type, source, storage_path, mime_type, size_bytes, date_emission,
  date_fin, assureur, numero, couverture, status, verified_at)
select pg_temp.u('5e110000', x.i), pg_temp.u('5e100000', 1), x.type::public.document_type, 'essai',
  pg_temp.u('5e100000', 1) || '/demo-' || x.type || '.pdf', 'application/pdf', 1000,
  x.emission, x.fin, x.assureur, x.numero, x.couverture, 'valide', now()
from (values (1, 'kbis', current_date - 30, null::date, null, null, null),
             (2, 'decennale', null, current_date + 720, 'Assurance de démonstration', 'DEMO-DEC-0001', 'France métropolitaine'),
             (3, 'rc_pro', null, current_date + 720, 'Assurance de démonstration', 'DEMO-RCP-0001', null),
             (4, 'identite', null, null, null, null, null)) as x (i, type, emission, fin, assureur, numero, couverture)
on conflict (id) do nothing;

-- Charte (même contenu que l'étape « charte » des comptes d'essai) : sinon l'application s'ouvre
-- sur l'écran de signature.
insert into public.artisan_charter_acceptances (artisan_id, version, rules_count, signer_name, company, siret,
  signature_path, engagement_version)
select a.id, app.current_charter_version(), app.current_charter_rule_count(), 'Thomas Delmas (démonstration)',
  a.raison_sociale, a.siret, 'M10 30 L30 10 L50 30 L70 12 L90 28', app.current_engagement_version()
from public.artisans a where a.id = pg_temp.u('5e100000', 1) and not app.charter_signed(a.id)
on conflict do nothing;

-- Formule la plus complète (les magasins demandent un accès à toutes les fonctions), en période
-- d'essai : identifiants Stripe fictifs, sans engagement, rien à démarrer.
insert into public.subscriptions (id, artisan_id, plan_code, stripe_customer_id, stripe_subscription_id, status, trial_end)
values (pg_temp.u('5e120000', 1), pg_temp.u('5e100000', 1), 'entreprise', 'cus_demo_stores_1', 'sub_demo_stores_1',
  'trialing', now() + interval '2 years')
on conflict (id) do update set plan_code = excluded.plan_code, trial_end = excluded.trial_end;

-- Aucune relance automatique de devis.
insert into public.artisan_pricing_settings (artisan_id, quote_reminder_days, quote_reminder_before_end, validity_days)
values (pg_temp.u('5e100000', 1), 0, false, 90)
on conflict (artisan_id) do nothing;

-- ---------------------------------------------------------------- 3. projets et demandes
create temporary table demo_job (
  n int, status public.chantier_status, trade text, works text[], rooms text[], surface public.project_surface,
  budget public.project_budget, summary text, description text, brief text, message text,
  created timestamptz, responded timestamptz, rdv timestamptz, sent timestamptz, signed timestamptz,
  confirmed timestamptz, start_at timestamptz, start_date date, duration int, numero int
) on commit drop;
insert into demo_job values
  (1, 'cloture', 'plombier', '{chauffe-eau}', '{salle-de-bain}', 'moins_10', '1000_5000',
   'Remplacement du chauffe-eau électrique',
   'Notre chauffe-eau de 200 litres a plus de quinze ans et l''eau chaude ne tient plus le matin. Je voudrais le remplacer par un modèle équivalent, dans le placard de la salle de bain.',
   'Remplacement d''un chauffe-eau électrique vertical de 200 L dans un placard de salle de bain, 3e étage avec ascenseur.',
   'Bonjour, je suis disponible en fin de matinée la plupart des jours. Merci !',
   pg_temp.t(-47, '19:20'), pg_temp.t(-46, '08:05'), pg_temp.t(-45, '10:00'), pg_temp.t(-44, '18:40'), pg_temp.t(-43, '20:12'),
   pg_temp.t(-42, '09:30'), pg_temp.t(-36, '08:00'), (pg_temp.t(-36, '08:00'))::date, 1, 1),
  (2, 'en_cours', 'carreleur', '{carrelage-sol,faience}', '{salle-de-bain}', 'moins_10', '1000_5000',
   'Rénovation de la salle de bain : carrelage et faïence',
   'Je souhaite refaire le carrelage du sol et la faïence de la salle de bain (environ 6,5 m²). La douche reste au même endroit.',
   'Salle de bain de 6,5 m² : dépose de l''ancien carrelage et de la faïence, nouveau sol en grand format, faïence toute hauteur, étanchéité en zone de douche.',
   'Bonjour, vous avez déjà changé notre chauffe-eau : je serais ravie que vous refassiez aussi la salle de bain.',
   pg_temp.t(-25, '20:40'), pg_temp.t(-24, '07:50'), pg_temp.t(-22, '14:00'), pg_temp.t(-20, '19:05'), pg_temp.t(-18, '21:00'),
   pg_temp.t(-17, '08:15'), pg_temp.t(-3, '08:00'), (pg_temp.t(-3, '08:00'))::date, 10, 2),
  (3, 'devis_envoye', 'plombier', '{sanitaires,recherche-fuite}', '{cuisine}', 'moins_10', 'moins_1000',
   'Fuite sous l''évier et remplacement du mitigeur',
   'Le mitigeur de la cuisine goutte et il y a une petite fuite sous l''évier, au niveau du siphon. Je voudrais remplacer le mitigeur et vérifier l''évacuation.',
   'Mitigeur de cuisine qui goutte et fuite au siphon sous l''évier : remplacement du mitigeur, contrôle et reprise de l''évacuation.',
   'Bonjour, pouvez-vous regarder le mitigeur de la cuisine ?',
   pg_temp.t(-7, '20:30'), pg_temp.t(-6, '08:10'), pg_temp.t(-4, '09:00'), pg_temp.t(-2, '18:20'), null,
   null, null, (pg_temp.t(30, '08:00'))::date, 1, 3),
  (4, 'rdv_planifie', 'plombier', '{sanitaires}', '{wc}', 'moins_10', 'moins_1000',
   'Remplacement des toilettes par un modèle suspendu',
   'Je voudrais remplacer les toilettes actuelles par un modèle suspendu, plus facile à nettoyer.',
   'Dépose d''un WC au sol et pose d''un WC suspendu avec bâti-support, habillage à prévoir.',
   'Bonjour, je peux vous envoyer des photos si besoin.',
   pg_temp.t(-2, '20:10'), pg_temp.t(-1, '08:30'), pg_temp.t(20, '09:30'), null, null, null, null, null, null, null),
  (5, null, 'carreleur', '{faience}', '{cuisine}', 'moins_10', 'moins_1000',
   'Crédence de la cuisine en faïence',
   'Je voudrais une crédence en faïence derrière le plan de travail de la cuisine, sur environ 3 mètres.',
   'Pose d''une crédence en faïence sur environ 3 m de plan de travail, support plâtre peint à préparer.',
   'Bonjour, seriez-vous disponible pour la cuisine aussi ?',
   now() - interval '3 hours', null, null, null, null, null, null, null, null, null);

insert into public.projects (id, user_id, status, description, summary, trade_code, lieu_type, room_codes,
  work_type_codes, surface, ville_code_insee, ville_nom, code_postal, adresse, location, ville_location,
  date_mode, criteria_validated_at, budget, artisan_brief, analyzed_at, created_at, updated_at)
select pg_temp.u('5e200000', j.n), pg_temp.u('5e000000', 1), 'demande_envoyee', j.description, j.summary, j.trade,
  'appartement', j.rooms, j.works, j.surface, '06088', 'Nice', '06000', '12 allée des Exemples',
  extensions.st_setsrid(extensions.st_makepoint(7.2580, 43.6990), 4326)::extensions.geography,
  extensions.st_setsrid(extensions.st_makepoint(7.2620, 43.7034), 4326)::extensions.geography,
  'des_que_possible', j.created, j.budget, j.brief, j.created, j.created - interval '5 minutes', j.created
from demo_job j;

-- Demande 5 : à traiter, avec une échéance longue (l'examen peut prendre plusieurs jours).
insert into public.requests (id, project_id, artisan_id, particulier_id, message, contact_phone, callback_mode,
  status, expires_at, responded_at, created_at, updated_at)
select pg_temp.u('5e300000', j.n), pg_temp.u('5e200000', j.n), pg_temp.u('5e100000', 1), pg_temp.u('5e000000', 1),
  j.message, '+33639980011', 'des_que_possible',
  case when j.n = 5 then 'envoyee' else 'acceptee' end::public.request_status,
  case when j.n = 5 then now() + interval '14 days' else j.created + interval '72 hours' end,
  j.responded, j.created, coalesce(j.responded, j.created)
from demo_job j;
update public.projects p set logement = app.logement_snapshot(p.user_id, p.code_postal)
where p.user_id = pg_temp.u('5e000000', 1);

-- ---------------------------------------------------------------- 4. chantiers, visites, agenda
insert into public.chantiers (id, project_id, request_id, artisan_id, particulier_id, status, title, adresse,
  ville_nom, code_postal, start_at, created_at, updated_at)
select pg_temp.u('5e400000', j.n), pg_temp.u('5e200000', j.n), pg_temp.u('5e300000', j.n), pg_temp.u('5e100000', 1),
  pg_temp.u('5e000000', 1), j.status, j.summary, '12 allée des Exemples', 'Nice', '06000', j.start_at, j.responded, j.responded
from demo_job j where j.status is not null;

insert into public.appointments (id, chantier_id, starts_at, status, duration_minutes, reminder_sent_at, created_at, updated_at)
select pg_temp.u('5e410000', j.n), pg_temp.u('5e400000', j.n), j.rdv, 'planifie', 60, now(), j.responded, j.responded
from demo_job j where j.status is not null;

insert into public.chantier_work_slots (id, chantier_id, artisan_id, starts_at, ends_at, created_by, created_at)
select pg_temp.u('5e420000', d), pg_temp.u('5e400000', 2), pg_temp.u('5e100000', 1),
  j.start_at + make_interval(days => d), j.start_at + make_interval(days => d, hours => 9), pg_temp.u('5e000000', 2), j.confirmed
from demo_job j, generate_series(0, 13) as d
where j.n = 2 and extract(isodow from j.start_at + make_interval(days => d)) < 6
  and to_char(j.start_at + make_interval(days => d), 'MM-DD') not in ('12-25', '01-01')
on conflict do nothing;

-- ---------------------------------------------------------------- 5. devis
insert into public.quotes (id, chantier_id, artisan_id, version, status, created_at, updated_at)
select pg_temp.u('5e500000', j.n), pg_temp.u('5e400000', j.n), pg_temp.u('5e100000', 1), 1, 'brouillon',
  j.sent - interval '1 hour', j.sent - interval '1 hour'
from demo_job j where j.sent is not null;

insert into public.quote_lines (id, quote_id, position, type, designation, description, quantity_milli, unit,
  unit_price_ht_cents, vat_rate_bp, total_ht_cents, created_at, updated_at)
select pg_temp.u('5e510000', l.q * 100 + l.pos), pg_temp.u('5e500000', l.q), l.pos, l.type::public.quote_line_type,
  l.designation, l.description, l.qty, l.unit::public.quote_unit, l.price, 1000, app.quote_line_total(l.qty, l.price),
  j.sent - interval '1 hour', j.sent - interval '1 hour'
from (values
  (1, 1, 'materiel', 'Chauffe-eau électrique vertical 200 L', 'Résistance stéatite, garantie cuve 5 ans', 1000, 'u', 58900),
  (1, 2, 'materiel', 'Groupe de sécurité, raccords et flexibles inox', null, 1000, 'forfait', 6800),
  (1, 3, 'main_oeuvre', 'Dépose, vidange et évacuation de l''ancien ballon', null, 1000, 'forfait', 9000),
  (1, 4, 'main_oeuvre', 'Pose, raccordement et mise en service', null, 3000, 'h', 5500),
  (2, 1, 'main_oeuvre', 'Dépose du carrelage et de la faïence, évacuation des gravats', null, 1000, 'forfait', 48000),
  (2, 2, 'main_oeuvre', 'Ragréage du sol et étanchéité en zone de douche', null, 1000, 'forfait', 27600),
  (2, 3, 'materiel', 'Carrelage de sol grès cérame 60 × 60 aspect pierre', 'Surface posée + 10 % de coupes', 7200, 'm2', 4200),
  (2, 4, 'main_oeuvre', 'Pose du carrelage de sol collé, joints', null, 6500, 'm2', 4500),
  (2, 5, 'materiel', 'Faïence murale 30 × 60 blanc mat', 'Surface posée + 10 % de coupes', 19800, 'm2', 3200),
  (2, 6, 'main_oeuvre', 'Pose de la faïence murale toute hauteur', null, 18000, 'm2', 4800),
  (3, 1, 'materiel', 'Mitigeur d''évier avec douchette', 'Cartouche céramique, finition chromée', 1000, 'u', 14900),
  (3, 2, 'materiel', 'Siphon, joints et raccords', null, 1000, 'forfait', 2400),
  (3, 3, 'main_oeuvre', 'Remplacement du mitigeur, reprise de l''évacuation et essais', null, 2000, 'h', 5500)
) as l (q, pos, type, designation, description, qty, unit, price)
join demo_job j on j.n = l.q;

select app.refresh_quote_totals(pg_temp.u('5e500000', j.n)) from demo_job j where j.sent is not null;

with s as (
  select j.n, x.id, j.sent, j.signed, j.start_date, j.duration,
    format('DEVIS-%s-%s', to_char(j.sent, 'YYYY'), lpad(j.numero::text, 4, '0')) as numero,
    (j.sent)::date + 90 as valid_until,
    app.build_payment_schedule(x.total_ttc_cents, 30, 0) as schedule, app.quote_live_document(x.id) as doc
  from demo_job j join public.quotes x on x.id = pg_temp.u('5e500000', j.n)
)
update public.quotes x set
  status = case when s.signed is null then 'envoye' else 'signe' end::public.quote_status,
  numero = s.numero, sent_at = s.sent, valid_until = s.valid_until, start_date = s.start_date,
  duration_days = s.duration, payment_schedule = s.schedule,
  document = s.doc || jsonb_build_object(
    'quote', (s.doc -> 'quote') || jsonb_build_object('status', 'envoye', 'numero', s.numero, 'issued_on', (s.sent)::date),
    'terms', jsonb_build_object('valid_until', s.valid_until, 'start_date', s.start_date,
      'duration_days', s.duration, 'schedule', s.schedule)),
  signed_at = s.signed,
  -- Aucun fichier derrière : generate-pdf refait alors le PDF depuis le document figé.
  signed_pdf_path = case when s.signed is not null then x.artisan_id || '/' || x.id || '/devis-signe.pdf' end,
  signature_proof_path = case when s.signed is not null then x.artisan_id || '/' || x.id || '/preuve-signature.pdf' end,
  updated_at = coalesce(s.signed, s.sent)
from s where x.id = s.id;

insert into public.quote_number_counters (artisan_id, year, last_number)
select pg_temp.u('5e100000', 1), y, 3
from unnest(array[extract(year from now())::int, extract(year from now() - interval '60 days')::int]) as y
on conflict (artisan_id, year) do nothing;

-- ---------------------------------------------------------------- 6. paiements, factures, PV
insert into public.payments (id, quote_id, chantier_id, artisan_id, kind, amount_cents, status, stripe_account_id,
  stripe_checkout_session_id, stripe_payment_intent_id, paid_at, created_at, updated_at)
select pg_temp.u('5e600000', j.n * 10 + 1), q.id, q.chantier_id, q.artisan_id, 'acompte',
  (select (s ->> 'amount_cents')::bigint from jsonb_array_elements(q.payment_schedule) s where s ->> 'trigger' = 'signature'),
  'paye', 'acct_demo_stores_1', 'cs_demo_stores_' || j.n || '1_' || to_char(now(), 'YYYYMMDDHH24MISS'),
  'pi_demo_stores_' || j.n || '1_' || to_char(now(), 'YYYYMMDDHH24MISS'),
  j.signed + interval '4 minutes', j.signed + interval '1 minute', j.signed + interval '4 minutes'
from demo_job j join public.quotes q on q.id = pg_temp.u('5e500000', j.n) where j.signed is not null;
insert into public.payments (id, quote_id, chantier_id, artisan_id, kind, amount_cents, status, stripe_account_id,
  stripe_checkout_session_id, stripe_payment_intent_id, paid_at, created_at, updated_at)
select pg_temp.u('5e600000', 12), q.id, q.chantier_id, q.artisan_id, 'solde', app.quote_balance(q.id), 'paye',
  'acct_demo_stores_1', 'cs_demo_stores_12_' || to_char(now(), 'YYYYMMDDHH24MISS'),
  'pi_demo_stores_12_' || to_char(now(), 'YYYYMMDDHH24MISS'),
  pg_temp.t(-36, '17:26'), pg_temp.t(-36, '17:24'), pg_temp.t(-36, '17:26')
from public.quotes q where q.id = pg_temp.u('5e500000', 1);

select app.create_payment_invoice(p.id) from public.payments p
where p.artisan_id = pg_temp.u('5e100000', 1) order by p.paid_at;
update public.invoices i
set issued_on = (p.paid_at)::date, document = jsonb_set(i.document, '{invoice,issued_on}', to_jsonb((p.paid_at)::date)),
    created_at = p.paid_at, updated_at = p.paid_at
from public.payments p where p.id = i.payment_id and p.artisan_id = pg_temp.u('5e100000', 1);

insert into public.receptions (id, chantier_id, quote_id, artisan_id, numero, status, issued_on, with_reserves,
  reserves, document, signed_at, signed_pdf_path, signature_proof_path, created_at, updated_at)
select r.id, q.chantier_id, q.id, q.artisan_id, r.numero, 'signe', (r.signed)::date, false, null,
  jsonb_build_object(
    'reception', jsonb_build_object('id', r.id, 'artisan_id', q.artisan_id, 'chantier_id', q.chantier_id,
      'numero', r.numero, 'issued_on', (r.signed)::date, 'with_reserves', false, 'reserves', null),
    'quote', jsonb_build_object('numero', q.numero, 'signed_on', (q.signed_at)::date, 'total_ttc_cents', q.total_ttc_cents,
      'deposit_percent', 30),
    'paid_cents', (select coalesce(sum(p.amount_cents), 0) from public.payments p
                   where p.quote_id = q.id and p.status = 'paye' and p.paid_at < r.signed),
    'finished_on', (r.signed)::date,
    'issuer', q.document -> 'issuer', 'client', q.document -> 'client', 'chantier', q.document -> 'chantier'),
  r.signed, q.artisan_id || '/' || r.id || '/pv-signe.pdf', q.artisan_id || '/' || r.id || '/preuve-signature.pdf',
  r.signed - interval '10 minutes', r.signed
from public.quotes q,
  (select pg_temp.u('5e700000', 1) as id, pg_temp.t(-36, '17:20') as signed,
    format('PV-%s-R01', to_char(pg_temp.t(-36, '17:20'), 'YYYY')) as numero) r
where q.id = pg_temp.u('5e500000', 1);
insert into public.reception_number_counters (artisan_id, year, last_number)
values (pg_temp.u('5e100000', 1), extract(year from pg_temp.t(-36, '17:20'))::int, 1)
on conflict (artisan_id, year) do nothing;

-- ---------------------------------------------------------------- 7. historique
insert into public.chantier_events (id, chantier_id, event, from_status, to_status, actor_id, actor_role, details, created_at)
select pg_temp.u('5e800000', e.n * 100 + e.i), c.id, e.event::public.chantier_event, e.f::public.chantier_status,
  e.t::public.chantier_status, case when e.by_artisan then pg_temp.u('5e000000', 2) end,
  case when e.by_artisan then 'artisan' else 'systeme' end,
  case e.event
    when 'rdv_fixe' then jsonb_build_object('rendez_vous', j.rdv)
    when 'devis_envoye' then jsonb_build_object('quote_id', q.id, 'numero', q.numero, 'montant_ttc', q.total_ttc_cents)
    when 'devis_signe' then jsonb_build_object('quote_id', q.id, 'numero', q.numero, 'montant_ttc', q.total_ttc_cents, 'sans_acompte', false)
    when 'acompte_paye' then (select jsonb_build_object('payment_id', p.id, 'montant', p.amount_cents) from public.payments p where p.quote_id = q.id and p.kind = 'acompte')
    when 'solde_paye' then (select jsonb_build_object('payment_id', p.id, 'montant', p.amount_cents) from public.payments p where p.quote_id = q.id and p.kind = 'solde')
    when 'date_confirmee' then jsonb_build_object('demarrage', j.start_at)
    when 'pv_sans_reserves' then (select jsonb_build_object('reception_id', r.id, 'numero', r.numero) from public.receptions r where r.chantier_id = c.id)
    else '{}'::jsonb end,
  case e.i when 1 then j.responded when 2 then j.sent when 3 then j.signed when 4 then j.signed + interval '4 minutes'
    when 5 then j.confirmed when 6 then j.start_at when 7 then pg_temp.t(-36, '16:45')
    when 8 then pg_temp.t(-36, '17:20') when 9 then pg_temp.t(-36, '17:26') end
from (
  select j2.n, x.* from demo_job j2, (values
    (1, 'rdv_fixe', 'demande_envoyee', 'rdv_planifie', true), (2, 'devis_envoye', 'rdv_planifie', 'devis_envoye', true),
    (3, 'devis_signe', 'devis_envoye', 'devis_signe', false), (4, 'acompte_paye', 'devis_signe', 'acompte_paye', false),
    (5, 'date_confirmee', 'acompte_paye', 'planifie', true), (6, 'demarrage', 'planifie', 'en_cours', false),
    (7, 'fin_declaree', 'en_cours', 'travaux_termines', true), (8, 'pv_sans_reserves', 'travaux_termines', 'receptionne', false),
    (9, 'solde_paye', 'receptionne', 'cloture', false)) as x (i, event, f, t, by_artisan)
  where x.i <= case j2.n when 1 then 9 when 2 then 6 when 3 then 2 when 4 then 1 else 0 end
) e
join demo_job j on j.n = e.n
join public.chantiers c on c.id = pg_temp.u('5e400000', e.n)
left join public.quotes q on q.chantier_id = c.id;

-- ---------------------------------------------------------------- 8. avis, journal, messages
insert into public.reviews (id, chantier_id, artisan_id, particulier_id, author_name, quality, delays, communication,
  cleanliness, value_for_money, score, comment, experience_on, reply, replied_at, created_at, updated_at)
values (pg_temp.u('5e900000', 1), pg_temp.u('5e400000', 1), pg_temp.u('5e100000', 1), pg_temp.u('5e000000', 1),
  'Élise G.', 100, 100, 90, 100, 'excellent', app.review_score(100, 100, 90, 'excellent'),
  'Avis de démonstration : le chauffe-eau a été remplacé en une journée, comme prévu, avec des explications claires.',
  (pg_temp.t(-36, '17:20'))::date, 'Merci beaucoup pour votre confiance !',
  pg_temp.t(-33, '08:15'), pg_temp.t(-34, '19:30'), pg_temp.t(-33, '08:15'));
select app.refresh_artisan_score(pg_temp.u('5e100000', 1));

insert into public.chantier_updates (id, chantier_id, author_id, kind, message, created_at)
select pg_temp.u('5ea00000', x.i), pg_temp.u('5e400000', 2), pg_temp.u('5e000000', 2), 'message', x.m, x.at
from (values
  (1, pg_temp.t(-3, '17:40'), 'Premier jour : ancien carrelage et faïence déposés, gravats évacués.'),
  (2, pg_temp.t(-2, '18:05'), 'Sol ragréé et étanchéité posée en zone de douche. Séchage cette nuit.'),
  (3, pg_temp.t(-1, '17:30'), 'Carrelage du sol posé. La faïence commence au prochain passage.')) as x (i, at, m);

insert into public.messages (id, chantier_id, author_id, kind, body, read_at, created_at)
select pg_temp.u('5eb00000', x.c * 100 + x.i), pg_temp.u('5e400000', x.c),
  case when x.artisan then pg_temp.u('5e000000', 2) else pg_temp.u('5e000000', 1) end, 'texte', x.m,
  case when x.lu then x.at + interval '20 minutes' end, x.at
from (values
  (2, 1, true, pg_temp.t(-4, '19:02'), 'Bonsoir, je vous confirme mon arrivée demain à 8 h. Pensez à vider les meubles de la salle de bain.', true),
  (2, 2, false, pg_temp.t(-4, '19:20'), 'Parfait, merci ! Tout sera prêt.', true),
  (2, 3, true, pg_temp.t(-1, '17:35'), 'Le sol est posé. Évitez de marcher dessus jusqu''à demain matin.', false),
  (3, 1, true, pg_temp.t(-2, '18:22'), 'Bonjour, le devis pour le mitigeur est envoyé. Dites-moi si vous avez une question.', true),
  (3, 2, false, pg_temp.t(-1, '12:10'), 'Merci, je le regarde ce soir. Le mitigeur a-t-il une douchette ?', false),
  (4, 1, true, pg_temp.t(-1, '08:32'), 'Bonjour, c''est noté pour la visite. À bientôt !', false)
) as x (c, i, artisan, at, m, lu);

-- ---------------------------------------------------------------- 9. dépenses
insert into public.expenses (id, artisan_id, chantier_id, title, supplier_name, kind, category, origin, issued_on,
  paid_on, total_ht_cents, total_tva_cents, created_at, updated_at)
select pg_temp.u('5ec00000', x.i), pg_temp.u('5e100000', 1), case when x.c is not null then pg_temp.u('5e400000', x.c) end,
  x.title, x.supplier, x.kind::public.expense_kind, x.cat::public.expense_category, 'manuelle',
  current_date + x.d, current_date + x.d, x.ht, x.tva, pg_temp.t(x.d, '19:00'), pg_temp.t(x.d, '19:00')
from (values
  (1, 1, 'Chauffe-eau 200 L et groupe de sécurité', 'Fournisseur de démonstration', 'facture', 'materiaux', -37, 42000, 8400),
  (2, 2, 'Carrelage, faïence et colle', 'Fournisseur de démonstration', 'facture', 'materiaux', -5, 61500, 12300),
  (3, null, 'Carburant du fourgon', 'Station de démonstration', 'ticket', 'carburant', -6, 7083, 1417)
) as x (i, c, title, supplier, kind, cat, d, ht, tva);

-- ---------------------------------------------------------------- 10. notifications déjà « envoyee »
insert into public.notifications (id, user_id, type, channel, data, status, attempts, sent_at, read_at,
  created_at, updated_at, send_after)
select pg_temp.u('5ed00000', x.i), pg_temp.u('5e000000', x.u), x.type::public.notification_type, 'email', x.data,
  'envoyee', 1, x.at, case when x.lu then x.at + interval '1 hour' end, x.at, x.at, x.at
from (
  select 1 as i, 1 as u, 'devis_recu' as type, jsonb_build_object('chantier_id', c.id, 'titre', c.title, 'artisan', 'Atelier Delmas',
    'quote_id', q.id, 'numero', q.numero, 'montant_ttc', q.total_ttc_cents) as data, q.sent_at as at, false as lu
  from public.quotes q join public.chantiers c on c.id = q.chantier_id where q.id = pg_temp.u('5e500000', 3)
  union all
  select 2, 1, 'rdv_fixe', jsonb_build_object('chantier_id', c.id, 'titre', c.title, 'artisan', 'Atelier Delmas',
    'rendez_vous', (select rdv from demo_job where n = 4)), c.created_at, false
  from public.chantiers c where c.id = pg_temp.u('5e400000', 4)
  union all
  select 3, 2, 'nouvelle_demande', jsonb_build_object('request_id', pg_temp.u('5e300000', 5), 'titre', j.summary,
    'ville', 'Nice', 'client', 'Élise', 'urgence', false, 'expire_le', now() + interval '14 days'), j.created, false
  from demo_job j where j.n = 5
  union all
  select 4, 2, 'devis_signe', jsonb_build_object('chantier_id', c.id, 'titre', c.title, 'client', 'Élise',
    'numero', q.numero, 'montant_ttc', q.total_ttc_cents), q.signed_at, true
  from public.quotes q join public.chantiers c on c.id = q.chantier_id where q.id = pg_temp.u('5e500000', 2)
  union all
  -- Les deux relances de la demande 5 sont déjà faites : la tâche planifiée n'en enverra pas.
  select 10 + k, 2, 'demande_relance', jsonb_build_object('request_id', pg_temp.u('5e300000', 5), 'etape', k,
    'titre', j.summary, 'ville', 'Nice'), now() - make_interval(mins => 30 - k), true
  from demo_job j, generate_series(1, 2) as k where j.n = 5
) x;

-- Niveau et badges d'après les données, sans notification.
select app.refresh_gamification(pg_temp.u('5e100000', 1), false);

commit;
