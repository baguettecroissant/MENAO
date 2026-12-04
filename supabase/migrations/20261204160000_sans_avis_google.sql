-- Offre de lancement (F-233, ADR 0431) : la ligne « Demande d'avis Google après la réception »
-- est retirée du comparatif des formules, à la demande de l'utilisateur (04/12/2026).
delete from public.plan_features where libelle = 'Demande d''avis Google après la réception';
