-- Lot 4 de la refonte de l'espace artisan (F-331) : messagerie riche. Nouveaux types de messages,
-- dans leur propre migration (une valeur d'enum ne sert qu'après la fin de la transaction qui
-- l'ajoute) :
-- - « vocal » : message vocal enregistré (2 minutes au plus), lu par les deux parties ;
-- - « creneaux » : l'artisan propose 1 à 3 créneaux, le particulier en choisit un ;
-- - « demande_photos » : l'artisan demande des photos, le particulier y répond d'un toucher ;
-- - « note » : note interne à l'entreprise, rangée à part (table chantier_notes, jamais dans
--   messages) ; la valeur ne sert qu'à l'affichage du fil.
alter type public.message_kind add value if not exists 'vocal';
alter type public.message_kind add value if not exists 'creneaux';
alter type public.message_kind add value if not exists 'demande_photos';
alter type public.message_kind add value if not exists 'note';
