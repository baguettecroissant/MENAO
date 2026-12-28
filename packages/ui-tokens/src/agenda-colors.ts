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

/** Un ton de la vue « Chantiers » : fond de la barre, trait et texte. */
export type WorksColor = { soft: string; strong: string; ink: string };

/** Vue « Chantiers » (F-450, F-451) : une couleur par groupe, la même sur le site et dans l'appli. */
export const WORKS_COLORS = {
  en_cours: { soft: "#fbdcc4", strong: "#e0701f", ink: "#9a3f0b" },
  a_venir: { soft: "#bccaff", strong: "#4869f6", ink: "#2746c9" },
  a_planifier: { soft: "#fdf0c8", strong: "#b45309", ink: "#92400e" },
  termines: { soft: "#cdeedd", strong: "#17784e", ink: "#12633f" },
} as const satisfies Record<string, WorksColor>;
