-- Taille de chantiers (F-334, ADR 0517) : deux motifs de refus d'une demande, dans leur propre
-- migration (une valeur d'enum ne sert qu'après la fin de la transaction qui l'ajoute) :
-- - « trop_petit » : chantier trop petit pour l'entreprise ;
-- - « trop_gros » : chantier trop gros pour l'entreprise.
-- Relevés par la tour de contrôle pour corriger les estimations (admin_job_size_stats). Mêmes
-- valeurs dans packages/core/src/requests.ts (REFUSAL_REASONS).
alter type public.refusal_reason add value if not exists 'trop_petit';
alter type public.refusal_reason add value if not exists 'trop_gros';
