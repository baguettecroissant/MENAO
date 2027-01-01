-- F-514 (ADR 0673) : « inscrit » dans la suite d'une visite, et deux notifications des conseillers
-- (présentation ouverte, mot reçu). Valeurs d'enum ajoutées dans leur propre migration.
alter type public.tour_outcome add value if not exists 'inscrit';
alter type public.notification_type add value if not exists 'conseiller_livret';
alter type public.notification_type add value if not exists 'conseiller_mot';
