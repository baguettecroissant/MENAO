-- Lot 126, « Besoin d'aide ? » (F-338, ADR 0521) : types de notification, à part car une nouvelle
-- valeur ne s'utilise pas dans la migration qui la crée.
-- - « equipe_aide_demandee » : un artisan attend un appel ou une visio (admins et support) ;
-- - « conseiller_aide » : le même événement, pour le commercial qui a inscrit l'artisan ;
-- - « aide_visio » : la visio est réservée ou commence, avec le lien (artisan) ;
-- - « aide_injoignable » : l'équipe a appelé sans réponse, une autre heure à choisir (artisan) ;
-- - « aide_lien » : le lien pour reprendre, ou la vidéo de l'étape, envoyé pendant l'appel (artisan).
alter type public.notification_type add value if not exists 'equipe_aide_demandee';
alter type public.notification_type add value if not exists 'conseiller_aide';
alter type public.notification_type add value if not exists 'aide_visio';
alter type public.notification_type add value if not exists 'aide_injoignable';
alter type public.notification_type add value if not exists 'aide_lien';
