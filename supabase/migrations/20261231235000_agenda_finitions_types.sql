-- Lot 6 de la refonte de l'espace artisan (F-333, ADR 0516) : agenda, couleurs franches et
-- finitions. Nouveaux types dans leur propre migration (une valeur d'enum ne sert qu'après la fin
-- de la transaction qui l'ajoute) :
-- - « visite_annulee » : visite annulée depuis l'agenda, inscrite au journal du chantier sans
--   changer son état (un chantier en « rdv_planifie » sans visite est « Rendez-vous à fixer ») ;
-- - « rdv_a_decaler » : le client répond « Je dois décaler » au rappel de la veille, l'artisan
--   est prévenu.
alter type public.chantier_event add value if not exists 'visite_annulee';
alter type public.notification_type add value if not exists 'rdv_a_decaler';
