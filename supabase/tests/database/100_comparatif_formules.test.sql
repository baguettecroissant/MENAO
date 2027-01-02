-- Comparatif des formules (F-15, ADR 0200) : accroche et limites des formules, lignes du
-- comparatif lisibles par tous (page Espace Pro), jamais modifiables depuis un compte.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select is(
  (select relrowsecurity from pg_class where oid = 'public.plan_features'::regclass),
  true,
  'RLS activée sur plan_features');
select is(
  (select count(*)::int from public.plan_features
   where not (valeurs ?& array['base', 'premium', 'entreprise'])),
  0,
  'chaque ligne du comparatif donne une valeur pour les 3 formules');
select is((select count(*)::int from public.plans where accroche is null), 0,
  'chaque formule a une accroche');
select results_eq(
  $$ select limites ->> 'demandes_mois', limites ->> 'comptes' from public.plans where code <> 'logiciel' order by ordre $$,
  $$ values ('5'::text, '1'::text), ('15', '3'), (null, '10') $$,
  'demandes par mois (5, 15, illimitées) et comptes (1, 3, 10)');
select is(
  (select count(*)::int from public.plan_features where valeurs ->> 'base' = 'false'
   and categorie = 'Votre argent' and libelle = 'Acompte et solde payés en ligne'),
  0,
  'les paiements en ligne restent dans Base');

-- Rubrique de Manon (ADR 0265, renommée par les ADR 0368 et 0600) : alignée sur les droits des
-- formules (ADR 0231).
select is(
  (select count(*)::int from public.plan_features where categorie = 'Manon, votre assistante personnelle'), 9,
  'comparatif : 9 lignes « Manon, votre assistante personnelle »');
select is(
  (select valeurs from public.plan_features where libelle = 'Manon dans MENAO'),
  '{"base": true, "premium": true, "entreprise": true}'::jsonb,
  'Manon dans MENAO : dans toutes les formules');
select is(
  (select jsonb_agg(p ->> 'fort') from public.plans, jsonb_array_elements(points) p
   where code = 'base' and p ->> 'fort' like 'Manon%'),
  '["Manon, votre assistante"]'::jsonb,
  'carte de Base : Manon citée une seule fois');
select is(
  (select valeurs ->> 'base' from public.plan_features
   where categorie = 'Manon, votre assistante personnelle' and libelle = 'Manon au téléphone'),
  'false',
  'Manon au téléphone : pas dans Base, comme plans.limites.agents.secretaire');

-- Parler à l'assistante (F-496) : dès Premium, avec les minutes que la formule donne vraiment.
select is(
  (select valeurs from public.plan_features where libelle = 'Conversation à la voix avec Manon'),
  (select jsonb_object_agg(code, case
      when (limites -> 'agents' ->> 'assistante_minutes')::int > 0
        then to_jsonb((limites -> 'agents' ->> 'assistante_minutes') || ' min par mois')
      else 'false'::jsonb end)
   from public.plans where code <> 'logiciel'),
  'conversation à la voix : les minutes du comparatif sont celles des formules');
select is(
  (select array_agg(p ->> 'texte' order by ordre) from public.plans, jsonb_array_elements(points) p
   where p ->> 'fort' = 'Parlez à Manon'),
  array['et elle vous répond de vive voix, dans MENAO · 200 min par mois',
        'et elle vous répond de vive voix, dans MENAO · 500 min par mois'],
  'cartes Premium et Ultimate : elles le disent, avec leurs minutes');

-- ---------- Visiteur ----------
set local role anon;
select ok((select count(*) from public.plan_features) > 30, 'visiteur : comparatif lisible');
select throws_ok(
  $$ insert into public.plan_features (categorie, libelle) values ('Pirate', 'Pirate') $$,
  '42501', null, 'visiteur : aucun ajout');
select throws_ok($$ update public.plan_features set libelle = 'Pirate' $$, '42501', null,
  'visiteur : aucune modification');
reset role;

-- ---------- Compte connecté ----------
set local role authenticated;
select ok((select count(*) from public.plan_features) > 30, 'compte connecté : comparatif lisible');
select throws_ok($$ delete from public.plan_features $$, '42501', null,
  'compte connecté : aucune suppression');
select throws_ok($$ update public.plans set accroche = 'Pirate' $$, '42501', null,
  'compte connecté : ne modifie pas les formules');
reset role;

select * from finish();
rollback;
