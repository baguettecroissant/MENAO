/**
 * Listes qui peuvent être vides (ADR 0095) : le site et l'application posent sur chacune un objet
 * réel (F-353 et F-376), choisi dans leur brique `EmptyState`.
 */
export type IllustrationName =
  | "chantiers"
  | "demandes"
  | "messages"
  | "documents"
  | "agenda"
  | "avis"
  | "devis"
  | "notifications";
