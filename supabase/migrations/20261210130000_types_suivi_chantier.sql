-- Suivi du chantier (F-268, lot 8a du test de A à Z, ADR 0464) : valeurs d'enum dans leur propre
-- migration (une valeur d'enum ne sert pas dans la transaction qui la crée).
-- - « effectue » : visite close quand le chantier avance au-delà du rendez-vous (devis envoyé…).
-- - « demarrage_paye » : paiement du démarrage inscrit au journal du chantier, comme l'acompte.
alter type public.appointment_status add value 'effectue';
alter type public.chantier_event add value 'demarrage_paye';
