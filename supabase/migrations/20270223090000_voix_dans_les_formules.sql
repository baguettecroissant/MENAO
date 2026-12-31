-- Parler à l'assistante, formule par formule (F-496), demande de la direction du 31/12/2026 : le
-- comparatif et les cartes ne disaient pas que la conversation à la voix commence avec Premium.
-- Aucun prix ni aucun droit ne change : les minutes sont celles de `limites.agents.assistante_minutes`.

update public.plan_features
set detail = 'Vous lui écrivez ou lui dictez, elle le fait : agenda, rappels, dépenses, recherches. Un message à un client attend votre accord.',
    ordre = 59
where libelle = 'Manon dans MENAO';

insert into public.plan_features (categorie, libelle, detail, valeurs, ordre)
select 'Manon, votre assistante personnelle', 'Conversation à la voix avec Manon',
  'Vous lui parlez, elle vous répond de vive voix, sur le site et dans l''application. Minutes à part de celles du téléphone.',
  '{"base": false, "premium": "200 min par mois", "entreprise": "500 min par mois"}'::jsonb, 60
where not exists (
  select 1 from public.plan_features where libelle = 'Conversation à la voix avec Manon');

-- « Minutes de voix » pouvait se lire comme la conversation : ce sont celles des appels.
update public.plan_features
set libelle = 'Minutes au téléphone incluses par mois'
where libelle = 'Minutes de voix incluses par mois';

-- Cartes : dit clairement dans chaque formule.
update public.plans
set points = points || '[{"texte": "Parler à Manon à la voix, dès Premium", "absent": true}]'::jsonb
where code = 'base'
  and not points @> '[{"texte": "Parler à Manon à la voix, dès Premium"}]'::jsonb;

update public.plans
set points = jsonb_insert(points, '{3}', '{"fort": "Parlez à Manon", "texte": "et elle vous répond de vive voix, dans MENAO · 200 min par mois"}'::jsonb)
where code = 'premium'
  and not points @> '[{"fort": "Parlez à Manon"}]'::jsonb;

update public.plans
set points = jsonb_insert(points, '{4}', '{"fort": "Parlez à Manon", "texte": "et elle vous répond de vive voix, dans MENAO · 500 min par mois"}'::jsonb)
where code = 'entreprise'
  and not points @> '[{"fort": "Parlez à Manon"}]'::jsonb;

-- Résumé des formules (inscription, assistant du site).
update public.plans p
set avantages = p.avantages || jsonb_build_array(x.texte)
from (values
  ('premium', 'Parlez à Manon, elle vous répond de vive voix · 200 minutes par mois'),
  ('entreprise', 'Parlez à Manon, elle vous répond de vive voix · 500 minutes par mois')) as x(code, texte)
where p.code = x.code and not p.avantages @> jsonb_build_array(x.texte);
