/**
 * Couleurs de l'agenda (F-450, ADR 0612), les mêmes sur le site et dans l'application : trois
 * seulement, douces. Bleu, un client à voir ; orange, un jour de chantier ; gris, le reste. Un
 * créneau proposé au client garde le bleu sur un contour pointillé. Le type est toujours écrit ou
 * dessiné sur la carte : aucune légende à apprendre. Contraste AA vérifié par les tests.
 */
export type AgendaColor = {
  /** Fond de la carte. */
  bg: string;
  /** Fond au survol, contour. */
  edge: string;
  /** Heure, type, icône. */
  fg: string;
  /** Point du mois, pastille de l'icône. */
  dot: string;
};

export const AGENDA_COLORS = {
  /** Visite chez un client, prise par Manon ou non. */
  client: { bg: "#e9eeff", edge: "#cfd9ff", fg: "#2746c9", dot: "#4869f6" },
  /** Jours de travaux et démarrage, quelle que soit l'étape du chantier. */
  chantier: { bg: "#fdeee2", edge: "#f8d7bd", fg: "#9a3f0b", dot: "#e0701f" },
  /** Créneau perso ou bureau, heures prises dans le calendrier du téléphone. */
  perso: { bg: "#efeeea", edge: "#dddbd3", fg: "#4a5263", dot: "#8a91a0" },
  /** Créneau proposé au client, pas encore choisi : contour pointillé. */
  propose: { bg: "#ffffff", edge: "#4869f6", fg: "#2746c9", dot: "#ffffff" },
} as const satisfies Record<string, AgendaColor>;

export type AgendaColorKind = keyof typeof AGENDA_COLORS;
