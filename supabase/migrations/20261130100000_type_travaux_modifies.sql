-- F-201 (lot 89b, ADR 0401) : le client est prévenu quand les jours de travaux de son chantier
-- changent dans l'agenda de l'artisan.
alter type public.notification_type add value if not exists 'travaux_modifies';
