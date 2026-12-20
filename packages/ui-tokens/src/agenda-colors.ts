/**
 * Couleurs franches de l'agenda (lot 6, F-333, ADR 0516) : blocs pleins, texte blanc, une
 * couleur par type, la même sur le site et dans l'appli. Chaque fond garde un contraste
 * d'au moins 4,5:1 avec le texte blanc ; une icône double toujours la couleur.
 */
export const AGENDA_COLORS = {
  /** Visite chez le client. */
  visite: { bg: "#1d4ed8", fg: "#ffffff" },
  /** Jours de travaux et démarrage, quelle que soit l'étape du chantier. */
  chantier: { bg: "#c2410c", fg: "#ffffff" },
  /** Rendez-vous pris par la secrétaire (Manon). */
  secretaire: { bg: "#be185d", fg: "#ffffff" },
  /** Créneau perso ou bureau. */
  creneau: { bg: "#3f4a5a", fg: "#ffffff" },
  /** Heures occupées lues dans le calendrier du téléphone : hachures grises. */
  occupe: { bg: "#f3f1ec", fg: "#5a6270", stripe: "#e4e2dc", border: "#d6d3cb" },
  /** Créneau proposé au client : contour pointillé. */
  propose: { bg: "#ffffff", fg: "#3451d1", border: "#4869f6" },
} as const;

export type AgendaColorKind = keyof typeof AGENDA_COLORS;
