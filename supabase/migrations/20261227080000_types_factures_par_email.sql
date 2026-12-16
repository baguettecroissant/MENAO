-- F-304, lot 115 C « Zéro saisie » (ADR 0497) : factures reçues par e-mail. Types de notification
-- pour le patron : « factures reçues par e-mail » (application et push) et « pièces refusées »
-- (l'e-mail d'explication). À part, car une nouvelle valeur d'énumération ne s'utilise pas dans la
-- migration qui la crée.
alter type public.notification_type add value 'factures_email_recues';
alter type public.notification_type add value 'factures_email_refusees';
