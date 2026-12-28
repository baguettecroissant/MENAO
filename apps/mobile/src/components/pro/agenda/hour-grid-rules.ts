/**
 * Règles et couleurs de l'agenda de l'appli d'avant F-450 (ADR 0612) : grille d'heures et couleurs
 * franches. Le site n'en a plus besoin ; ce fichier disparaît quand l'agenda de l'appli passe au
 * planning.
 */
import {
  minutesToTime,
  parisDateTime,
  timeToMinutes,
  type AgendaItem,
  type HoursRange,
  type Route,
} from "@menao/core";

/** Élément placé dans la grille, en minutes depuis minuit. */
type Timed = { startMinutes: number; endMinutes: number };

/** Heures affichées par la grille : 8 h – 18 h au moins, élargies aux horaires et aux événements. */
export function gridSpan(
  hours: readonly HoursRange[],
  events: readonly Timed[],
): { start: number; end: number } {
  let start = 8 * 60;
  let end = 18 * 60;
  for (const h of hours) {
    start = Math.min(start, timeToMinutes(h.start));
    end = Math.max(end, timeToMinutes(h.end));
  }
  for (const e of events) {
    start = Math.min(start, e.startMinutes);
    end = Math.max(end, e.endMinutes);
  }
  return { start: Math.floor(start / 60) * 60, end: Math.min(24 * 60, Math.ceil(end / 60) * 60) };
}

/**
 * Événements d'une journée placés en colonnes : ceux qui se chevauchent s'affichent côte à côte,
 * sur autant de colonnes que le groupe en demande.
 */
export function layoutDay<T extends Timed>(
  items: readonly T[],
): { item: T; column: number; columns: number }[] {
  const sorted = [...items].sort(
    (a, b) => a.startMinutes - b.startMinutes || b.endMinutes - a.endMinutes,
  );
  const out: { item: T; column: number; columns: number }[] = [];
  let group: { item: T; column: number; columns: number }[] = [];
  let columnEnds: number[] = [];
  let groupEnd = Number.NEGATIVE_INFINITY;
  const close = () => {
    const columns = columnEnds.length;
    for (const placed of group) placed.columns = columns;
    group = [];
    columnEnds = [];
  };
  for (const item of sorted) {
    if (item.startMinutes >= groupEnd) close();
    let column = columnEnds.findIndex((end) => end <= item.startMinutes);
    if (column === -1) column = columnEnds.push(item.endMinutes) - 1;
    else columnEnds[column] = item.endMinutes;
    const placed = { item, column, columns: 1 };
    group.push(placed);
    out.push(placed);
    groupEnd = Math.max(groupEnd, item.endMinutes);
  }
  close();
  return out;
}

/** Pas du glisser-déposer, en minutes. */
const AGENDA_SNAP_MINUTES = 15;

/** Minutes arrondies au pas du glisser-déposer, dans la journée. */
export function snapMinutes(minutes: number, step = AGENDA_SNAP_MINUTES): number {
  return Math.min(24 * 60, Math.max(0, Math.round(minutes / step) * step));
}

/** Résumé d'un jour : visites, chantiers, créneaux proposés et première heure. */
export function dayHeadline(
  items: readonly AgendaItem[],
  date: string,
): { visits: number; chantiers: number; proposed: number; first: string | null } {
  const ofDay = items
    .map((i) => ({ i, at: parisDateTime(new Date(i.start)) }))
    .filter(({ at }) => at.date === date);
  const firstAt = ofDay
    .filter(({ i }) => i.kind !== "propose" && i.kind !== "occupe")
    .reduce<number | null>(
      (min, { at }) => (min === null ? at.minutes : Math.min(min, at.minutes)),
      null,
    );
  return {
    visits: ofDay.filter(({ i }) => i.kind === "visite").length,
    chantiers: ofDay.filter(({ i }) => i.kind === "chantier" || i.kind === "demarrage").length,
    proposed: ofDay.filter(({ i }) => i.kind === "propose").length,
    first: firstAt === null ? null : minutesToTime(firstAt),
  };
}

/** Route totale d'une journée (éléments donnés) et première heure de départ. */
export function dayTravel(
  routes: ReadonlyMap<string, Route>,
  itemIds: readonly string[],
): { minutes: number; firstDepart: string | null } {
  const list = itemIds.flatMap((id) => {
    const r = routes.get(id);
    return r ? [r] : [];
  });
  return {
    minutes: list.reduce((sum, r) => sum + r.minutes, 0),
    firstDepart: list.map((r) => r.departAt).sort()[0] ?? null,
  };
}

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
