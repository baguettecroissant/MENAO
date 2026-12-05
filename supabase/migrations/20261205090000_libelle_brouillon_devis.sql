-- Comparatif (F-235, ADR 0433), décision de l'utilisateur du 05/12/2026 : le brouillon de devis
-- est préparé quand l'artisan accepte la demande, pas à sa réception. Le libellé le dit.
update public.plan_features
set libelle = 'Brouillon de devis prêt dès que vous acceptez'
where libelle = 'Brouillon de devis prêt dès la demande';
