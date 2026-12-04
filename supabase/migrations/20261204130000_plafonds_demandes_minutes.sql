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

-- Cartes Premium et Ultimate réécrites (demande de l'utilisateur du 04/12/2026) : accroches
-- « Recommandé pour… », bibliothèque de prix et Manon plus parlantes, plans de l'architecte en
-- option sur Premium, rappels d'Ultimate explicites.
-- Non construit à ce jour, d'où « à venir » : la lecture des plans hors Ultimate (droit à créer,
-- séparé des appels d'offres), la lecture du DWG (PDF et images seulement), le paiement en
-- plusieurs fois (Alma, refusé par Stripe aux comptes d'entreprise individuelle), et les rappels
-- par appel (SMS seulement aujourd'hui, ADR 0239).
update public.plans
set accroche = 'Recommandé pour les auto-entrepreneurs et les entreprises jusqu''à 10 salariés'
where code = 'premium';

update public.plans
set accroche = 'Recommandé pour les entreprises de plus de 10 salariés'
where code = 'entreprise';

update public.plans set points = '[
  {"fort": "Devis généré par l''IA", "texte": ": décrivez le chantier à Manon, votre assistante IA, il est chiffré"},
  {"fort": "Bibliothèque de prix fournisseurs", "texte": ": vos devis générés directement avec les prix fournisseurs tenus à jour"},
  {"fort": "Manon répond au téléphone", "texte": "quand vous n''êtes pas disponible et organise vos rendez-vous · 200 min"},
  {"fort": "Rappels SMS", "texte": "à vos clients · 100 par mois"},
  {"fort": "Suivi des paiements", "texte": "et relance des impayés"},
  {"fort": "Paiement en plusieurs fois", "texte": "pour vos clients · à venir"},
  {"fort": "En option", "texte": ": déposez les plans de l''architecte (PDF ou DWG), MENAO génère votre devis basé sur les plans fournis · à venir"}
]'::jsonb
where code = 'premium';

update public.plans set points = '[
  {"fort": "Déposez les plans de l''architecte", "texte": "(PDF ou DWG) : MENAO génère votre devis basé sur les plans fournis, chiffré avec vos prix · 10 plans par mois"},
  {"fort": "Appels d''offres", "texte": ": le DPGF de l''architecte rempli avec vos prix, rendu dans son fichier"},
  {"fort": "Questions sur vos plans", "texte": ", par exemple la surface de carrelage, avec le calcul"},
  {"fort": "500 minutes", "texte": "de Manon, votre assistante IA au téléphone"},
  {"fort": "Rappels automatiques", "texte": ": la veille d''un rendez-vous ou d''un démarrage de chantier, votre client reçoit un SMS à votre nom · 300 par mois"}
]'::jsonb
where code = 'entreprise';
