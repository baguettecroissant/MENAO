-- Paiement au démarrage ouvert à toutes les formules (F-233, ADR 0431 corrigée), décision de
-- l'utilisateur du 04/12/2026 : l'échéancier est un réglage de l'artisan, pas un avantage de
-- formule. Le verrou posé par 20261203120000 est retiré. À sa place, la carte Premium annonce le
-- paiement en plusieurs fois pour le client de l'artisan (organisme de financement), et met en
-- avant le devis généré par l'IA et la bibliothèque de prix fournisseurs.
--
-- TODO(legal) : le paiement en plusieurs fois du client n'est pas encore construit. À faire valider
-- avant l'ouverture des paiements : annonce d'une fonction à venir, information du client sur le
-- financement, partenaire retenu (Alma par Stripe Connect, sans commission pour MENAO).

-- ---------------------------------------------------------------------------
-- 1. Plus de droit de formule sur la tranche au démarrage
-- ---------------------------------------------------------------------------
update public.plans set limites = limites #- '{agents,echeancier}';

-- Les deux fonctions retrouvent leur texte d'avant le verrou (retiré en place, jamais recopié).
do $do$
declare
  v_def text;
  v_bloc text;
begin
  v_def := pg_catalog.pg_get_functiondef('public.set_payment_defaults(integer, integer)'::regprocedure);
  v_bloc := '
  if coalesce(p_start_percent, 0) > 0 then
    perform app.plan_right_artisan(v_artisan, ''echeancier'');
  end if;';
  if pg_catalog.strpos(v_def, v_bloc) = 0 then
    raise exception 'set_payment_defaults : verrou de l''échéancier introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_bloc, '');

  v_def := pg_catalog.pg_get_functiondef(
    'public.artisan_send_quote(uuid, integer, date, integer, boolean, integer)'::regprocedure);
  v_bloc := '
  if coalesce(p_start_percent, 0) > 0 then
    perform app.plan_right_artisan(q.artisan_id, ''echeancier'');
  end if;';
  if pg_catalog.strpos(v_def, v_bloc) = 0 then
    raise exception 'artisan_send_quote : verrou de l''échéancier introuvable';
  end if;
  execute pg_catalog.replace(v_def, v_bloc, '');
end;
$do$;

-- ---------------------------------------------------------------------------
-- 2. Comparatif et carte Premium
-- ---------------------------------------------------------------------------
update public.plan_features
set valeurs = '{"base": true, "premium": true, "entreprise": true}'::jsonb
where libelle = 'Échéancier en plusieurs tranches';

insert into public.plan_features (categorie, libelle, detail, valeurs, ordre) values
  ('Votre argent', 'Paiement en plusieurs fois pour vos clients',
   'Votre client règle en plusieurs fois, vous êtes payé en une fois.',
   '{"base": false, "premium": true, "entreprise": true}', 235)
on conflict (categorie, libelle) do nothing;

-- Carte Premium (demande du 04/12/2026) : d'abord ce qui décide un artisan, le devis généré par
-- l'IA et la bibliothèque de prix fournisseurs ; la tranche au démarrage n'y figure plus.
update public.plans set points = '[
  {"fort": "Devis généré par l''IA", "texte": ": décrivez le chantier à Manon, il est chiffré"},
  {"fort": "Bibliothèque de prix fournisseurs", "texte": ": catalogue importé, prix tenus à jour"},
  {"fort": "Manon répond au téléphone", "texte": "et prend vos rendez-vous · 300 min"},
  {"fort": "Rappels SMS", "texte": "à vos clients · 100 par mois"},
  {"fort": "Suivi des paiements", "texte": "et relance des impayés"},
  {"fort": "Paiement en plusieurs fois", "texte": "pour vos clients"}
]'::jsonb
where code = 'premium';

-- Carte Ultimate (demande du 04/12/2026) : une seule promesse, des plans au devis (DPGF depuis un
-- plan, ADR 0291 ; DPGF en devis, ADR 0289) ; les appels d'offres à part ; 10 plans par mois.
-- Formats lus : PDF et images (le DWG n'est pas lu, il n'est donc pas annoncé).
update public.plans set points = '[
  {"fort": "Déposez les plans de l''architecte", "texte": "(PDF) : MENAO en tire votre devis, chiffré avec vos prix · 10 plans par mois"},
  {"fort": "Appels d''offres", "texte": ": le DPGF de l''architecte rempli avec vos prix, rendu dans son fichier"},
  {"fort": "Questions sur vos plans", "texte": ", par exemple la surface de carrelage, avec le calcul"},
  {"fort": "1 000 minutes", "texte": "de Manon · 300 SMS"},
  {"texte": "Rappels à vos clients par appel et par SMS"}
]'::jsonb
where code = 'entreprise';

-- Lectures de plans : 10 par mois et par entreprise (au lieu de 30).
update public.platform_settings set value = '10' where key = 'plan_lectures_mois';
create or replace function app.plan_reading_quota(p_artisan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'used', (
      select count(*)::int from public.tender_plan_readings r
      where r.artisan_id = p_artisan
        and r.created_at >= (date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
    ),
    'limit', coalesce((
      select (s.value #>> '{}')::int from public.platform_settings s
      where s.key = 'plan_lectures_mois' and jsonb_typeof(s.value) = 'number'
    ), 10)
  )
$$;
revoke execute on function app.plan_reading_quota(uuid) from public, anon, authenticated;

update public.plan_features
set detail = 'Déposez les plans de l''architecte : quantités relevées, chiffrées avec vos prix, puis votre devis.',
    valeurs = '{"base": false, "premium": false, "entreprise": "10 plans par mois"}'::jsonb
where libelle = 'DPGF créé depuis un plan';

-- Carte Base (demande du 04/12/2026) : dire que le client paie en ligne, sur le compte de
-- l'artisan, pour qu'il soit payé plus vite.
update public.plans set points = (
  select jsonb_agg(
    case when p ->> 'texte' = 'Acompte et solde payés en ligne'
      then '{"fort": "Le client paie en ligne", "texte": ", directement sur votre compte : vous êtes payé plus vite"}'::jsonb
      else p end
    order by n)
  from jsonb_array_elements(points) with ordinality as e(p, n)
)
where code = 'base';
