-- Une seule Manon (F-432, ADR 0600), demande de l'utilisateur du 27/12/2026 : l'assistante
-- personnelle de l'artisan, dans MENAO pour toutes les formules, au téléphone avec Premium et
-- Ultimate. Aucun prix, aucun plafond et aucun droit ne change : seulement ce que le comparatif et
-- les cartes des formules disent d'elle.

update public.plan_features
set categorie = 'Manon, votre assistante personnelle'
where categorie = 'Manon, votre secrétaire';

update public.plan_features
set libelle = 'Manon au téléphone'
where libelle = 'Manon, secrétaire au téléphone';

update public.plan_features
set libelle = 'Lignes téléphoniques'
where libelle = 'Lignes de secrétaire';

insert into public.plan_features (categorie, libelle, detail, valeurs, ordre)
select 'Manon, votre assistante personnelle', 'Manon dans MENAO',
  'Vous lui demandez, elle le fait : agenda, rappels, dépenses, recherches. Un message à un client attend votre accord.',
  '{"base": true, "premium": true, "entreprise": true}'::jsonb, 60
where not exists (select 1 from public.plan_features where libelle = 'Manon dans MENAO');

-- Carte de Base : Manon en deuxième, juste après les devis. Premium et Ultimate la citent déjà.
update public.plans
set points = jsonb_insert(points, '{1}', jsonb_build_object(
  'fort', 'Manon, votre assistante',
  'texte', ': vous lui demandez, elle le fait dans MENAO'))
where code = 'base'
  and not exists (
    select 1 from jsonb_array_elements(points) p where p ->> 'fort' = 'Manon, votre assistante');
