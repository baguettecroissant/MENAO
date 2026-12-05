-- Présentation du devis (F-236, ADR 0434) : l'artisan reprend un devis expiré (« Renvoyer avec une
-- nouvelle date », « Revoir le devis »). Événement du chantier dans sa propre migration (une valeur
-- d'enum ne sert pas dans la transaction qui la crée).
alter type public.chantier_event add value 'renouvellement_devis';
