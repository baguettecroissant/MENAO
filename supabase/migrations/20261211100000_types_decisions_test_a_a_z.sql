-- Décisions après le test de A à Z (F-270, ADR 0466) : valeur d'enum dans sa propre migration (une
-- valeur d'enum ne sert pas dans la transaction qui la crée).
-- « rdv_annule » : l'artisan annule lui-même une visite restée à venir après l'envoi du devis ; le
-- client en est prévenu.
alter type public.notification_type add value 'rdv_annule';
