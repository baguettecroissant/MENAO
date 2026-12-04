-- Offre de lancement (F-233, ADR 0431) : la ligne « Demande d'avis Google après la réception »
-- est retirée du comparatif des formules, à la demande de l'utilisateur (04/12/2026).
delete from public.plan_features where libelle = 'Demande d''avis Google après la réception';

-- La ligne Ultimate « Plusieurs équipes sur un planning unifié » est retirée aussi : une entreprise
-- n'a qu'une équipe (patron, chefs, ouvriers) ; le planning partagé entre les comptes reste.
delete from public.plan_features where libelle = 'Plusieurs équipes sur un planning unifié';
