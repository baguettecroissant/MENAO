-- Brouillon de devis prêt dès l'acceptation (F-235, ADR 0433) : notification « Votre devis est
-- prêt à relire », dans sa propre migration (une valeur d'enum ne sert pas dans la transaction qui
-- la crée).
alter type public.notification_type add value 'brouillon_devis_pret';
