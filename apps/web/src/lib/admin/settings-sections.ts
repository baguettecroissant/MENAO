/**
 * Sections de la page Réglages (ADR 0284), dans l'ordre du sous-menu. À part de
 * `lib/admin/settings.ts` (lecture serveur) : le sous-menu et les liens « Réglages » sont aussi
 * affichés par le navigateur (ADR 0419).
 */
export const SETTINGS_SECTIONS = [
  "plateforme",
  "demandes",
  "accueil",
  "partenaires",
  "commerciaux",
  "lancement",
  "essai",
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** Dernière modification d'une section : date et nom de l'auteur (journal d'audit). */
export type SettingsChange = { at: string; by: string | null } | null;
