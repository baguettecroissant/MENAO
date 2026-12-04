-- F-234 (ADR 0432) : récapitulatif du soir (le lendemain) et du dimanche (la semaine) pour
-- l'artisan. Valeurs d'enum ajoutées dans leur propre migration.
alter type public.notification_type add value if not exists 'recap_demain';
alter type public.notification_type add value if not exists 'recap_semaine';
