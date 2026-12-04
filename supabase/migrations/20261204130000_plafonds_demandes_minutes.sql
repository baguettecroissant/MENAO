-- Plafonds de demandes reçues par mois (F-233, ADR 0431), décision de l'utilisateur du
-- 04/12/2026 : Base jusqu'à 5 au lieu de 10, Premium jusqu'à 15 au lieu de 25, Ultimate sans
-- plafond. Le plafond reste un maximum, jamais une promesse ; il prévient sans bloquer (ADR 0290).
update public.plans
set limites = jsonb_set(coalesce(limites, '{}'::jsonb), '{demandes_mois}', '5'::jsonb, true)
where code = 'base';

update public.plans
set limites = jsonb_set(coalesce(limites, '{}'::jsonb), '{demandes_mois}', '15'::jsonb, true)
where code = 'premium';

update public.plan_features
set valeurs = valeurs || '{"base": "Jusqu''à 5", "premium": "Jusqu''à 15"}'::jsonb
where libelle = 'Demandes reçues par mois';

-- Minutes de voix incluses par mois (Manon), même décision : Premium 200 au lieu de 300,
-- Ultimate 500 au lieu de 1 000. Les recharges restent en vente pour aller au-delà.
update public.plans
set limites = jsonb_set(limites, '{agents,voix_minutes}', '200'::jsonb, true)
where code = 'premium';

update public.plans
set limites = jsonb_set(limites, '{agents,voix_minutes}', '500'::jsonb, true)
where code = 'entreprise';

update public.plan_features
set valeurs = valeurs || '{"premium": "200", "entreprise": "500"}'::jsonb
where libelle = 'Minutes de voix incluses par mois';

-- Cartes des formules : les points qui citent les minutes.
update public.plans
set points = replace(points::text, 'et prend vos rendez-vous · 300 min', 'et prend vos rendez-vous · 200 min')::jsonb
where code = 'premium';

update public.plans
set points = replace(points::text, '"fort": "1 000 minutes"', '"fort": "500 minutes"')::jsonb
where code = 'entreprise';

-- Carte Base : mettre en avant ce que la formule comprend déjà (IA écrite, signature électronique,
-- relances, suivi), décision de l'utilisateur du 04/12/2026.
update public.plans set points = '[
  {"fort": "Devis et factures illimités", "texte": ", signature électronique du client"},
  {"fort": "IA écrite", "texte": ": dictée du devis, tickets de dépenses lus, aide dans votre espace"},
  {"fort": "Le client paie en ligne", "texte": ", directement sur votre compte : vous êtes payé plus vite"},
  {"fort": "Relances automatiques", "texte": "et envoi au comptable"},
  {"fort": "Suivi de chantier", "texte": ", agenda et récapitulatifs"},
  {"texte": "Fiche publique et avis vérifiés"}
]'::jsonb
where code = 'base';

-- Carte Premium : Manon présentée comme l'assistante IA de l'artisan.
update public.plans
set points = replace(points::text, ': décrivez le chantier à Manon, il est chiffré',
  ': décrivez le chantier à Manon, votre assistante IA, il est chiffré')::jsonb
where code = 'premium';
