-- F-305 : refus et annulation d'un avenant inscrits au journal du chantier. À part, car une
-- nouvelle valeur d'énumération ne s'utilise pas dans la migration qui la crée.

-- Avenant refusé par le client, annulé par le patron (sans changer l'état du chantier).
alter type public.chantier_event add value 'avenant_refuse';
alter type public.chantier_event add value 'avenant_annule';
