import type { Database } from "@menao/db";

export type ArtisanFileStatus = Database["public"]["Enums"]["artisan_status"];

/**
 * Onglets par statut des Dossiers artisans, après « Inscriptions en cours » (ADR 0283) : les
 * brouillons y sont tous, avec les dossiers validés mais pas encore visibles (ADR 0219). À part de
 * `artisan-files.ts` (lu par le serveur seulement) : l'écran du navigateur en a aussi besoin
 * (ADR 0419).
 */
export const ARTISAN_FILE_STATUSES = [
  "en_verification",
  "valide",
  "refuse",
  "suspendu",
  "radie",
] as const satisfies readonly ArtisanFileStatus[];

/** Filtre de la liste : un statut, le logiciel seul (F-515, dossiers en brouillon), ou tous les dossiers envoyés (les brouillons ont leur onglet). */
export type ArtisanFileFilter = ArtisanFileStatus | "logiciel" | "tous";
export const artisanFileFilter = (value: unknown): ArtisanFileFilter =>
  value === "logiciel" ? value : (ARTISAN_FILE_STATUSES.find((s) => s === value) ?? "tous");
