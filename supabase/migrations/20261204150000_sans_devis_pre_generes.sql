-- Comparatif (F-233, ADR 0431), décision de l'utilisateur du 04/12/2026 : la ligne « Devis
-- pré-générés selon vos paramètres » (Ultimate) disparaît. Pour un artisan, c'est le brouillon de
-- devis prêt dès la demande, qui se fera avec les réglages de l'entreprise (taux, marges, prix).
delete from public.plan_features
where libelle = 'Devis pré-générés selon vos paramètres';

-- Résumés des formules (`plans.avantages`, lus par l'assistant des pages Pro et en secours des
-- cartes) remis d'accord avec les cartes : plafonds 5 / 15, minutes 200 / 500, et rien qui ne soit
-- construit (brouillon dès la demande, marge réelle, plusieurs équipes : pas encore).
update public.plans set avantages = '[
  "Tout le contenu de Base",
  "Jusqu''à 15 demandes par mois, métiers illimités",
  "Devis généré par l''IA et bibliothèque de prix fournisseurs",
  "Manon répond au téléphone · 200 minutes par mois",
  "Rappels SMS à vos clients · 100 par mois",
  "3 comptes et appel de démarrage"
]'::jsonb
where code = 'premium';

update public.plans set avantages = '[
  "Tout le contenu de Premium",
  "Demandes illimitées",
  "Plans de l''architecte : MENAO génère votre devis · 10 plans par mois",
  "Appels d''offres : le DPGF de l''architecte rempli avec vos prix",
  "Manon · 500 minutes par mois, rappels SMS · 300 par mois",
  "Jusqu''à 10 comptes et interlocuteur dédié"
]'::jsonb
where code = 'entreprise';
