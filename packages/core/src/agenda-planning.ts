/**
 * Planning de l'artisan (F-450, ADR 0612) : une liste de jours et leurs rendez-vous, sans grille
 * horaire. Ce qui est libre se dit en mots (« Matin libre »), un chantier de plusieurs jours ne se
 * répète pas en grand, les jours fermés sans rien d'inscrit s'effacent. Dates AAAA-MM-JJ à Paris ;
 * le site et l'application s'en servent.
 */
import {
  SUGGESTED_HOURS,
  absenceOn,
  addDays,
  mondayOf,
  parisDateTime,
  rangesOn,
  timeToMinutes,
  weekdayOf,
  type Absence,
  type AgendaItem,
  type HoursRange,
} from "./agenda";
import { freeRangesOn, placeAgendaItem, type FreeRange, type PlacedAgendaItem } from "./agenda-day";

const NOON = 13 * 60;

/** Sans horaires renseignés, les horaires proposés au départ servent de base. */
const hoursOr = (hours: readonly HoursRange[]) => (hours.length > 0 ? hours : SUGGESTED_HOURS);

/** Ce qui reste libre un jour donné : la journée, une demi-journée, ou des plages. */
export type DayFree =
  | { kind: "journee" | "matin" | "apres_midi"; ranges: FreeRange[] }
  | { kind: "plages"; ranges: FreeRange[] };

/**
 * Temps libre d'un jour, à dire en deux mots. Null un jour passé, fermé, d'absence ou complet.
 */
export function dayFree({
  date,
  hours,
  absences,
  items,
  now,
}: {
  date: string;
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  items: readonly AgendaItem[];
  now: Date;
}): DayFree | null {
  const open = hoursOr(hours);
  const ranges = freeRangesOn({
    date,
    hours: open,
    absences,
    items: items.map(placeAgendaItem),
    now,
  });
  if (ranges.length === 0) return null;
  const work = rangesOn(open, weekdayOf(date));
  const untouched = (list: readonly HoursRange[]) =>
    list.length > 0 &&
    list.every((w) => ranges.some((r) => r.start === w.start && r.end === w.end));
  const morning = work.filter((w) => timeToMinutes(w.start) < NOON);
  const afternoon = work.filter((w) => timeToMinutes(w.start) >= NOON);
  if (untouched(work)) return { kind: "journee", ranges };
  const freeMorning = ranges.filter((r) => timeToMinutes(r.start) < NOON);
  const freeAfternoon = ranges.filter((r) => timeToMinutes(r.start) >= NOON);
  if (untouched(morning) && freeAfternoon.length === 0) return { kind: "matin", ranges };
  if (untouched(afternoon) && freeMorning.length === 0) return { kind: "apres_midi", ranges };
  return { kind: "plages", ranges };
}

/** Élément du planning ; `continued` : le même chantier que le jour affiché juste avant. */
export type PlanningEntry<T extends AgendaItem> = PlacedAgendaItem<T> & { continued: boolean };

export type PlanningDay<T extends AgendaItem, A extends Absence = Absence> = {
  date: string;
  entries: PlanningEntry<T>[];
  absence: A | null;
  free: DayFree | null;
  past: boolean;
};

export type PlanningWeek<T extends AgendaItem, A extends Absence = Absence> = {
  monday: string;
  /** Dernier jour demandé de la semaine. */
  last: string;
  /** « Cette semaine », « Semaine prochaine », ou les dates. */
  when: "cette" | "prochaine" | "autre";
  /** Jours à montrer : ni les jours fermés sans rien, ni les jours passés vides, ni la suite de congés. */
  days: PlanningDay<T, A>[];
  /** Rien d'inscrit de la semaine : une seule ligne suffit. */
  empty: boolean;
};

/** Planning jour par jour, groupé par semaine, dans l'ordre des jours demandés. */
export function planningWeeks<T extends AgendaItem, A extends Absence = Absence>({
  days,
  items,
  hours,
  absences,
  now,
}: {
  days: readonly string[];
  items: readonly T[];
  hours: readonly HoursRange[];
  absences: readonly A[];
  now: Date;
}): PlanningWeek<T, A>[] {
  const today = parisDateTime(now).date;
  const thisMonday = mondayOf(today);
  const byDay = new Map<string, PlacedAgendaItem<T>[]>();
  for (const item of items) {
    const placed = placeAgendaItem(item);
    const list = byDay.get(placed.date);
    if (list) list.push(placed);
    else byDay.set(placed.date, [placed]);
  }
  const weeks: PlanningWeek<T, A>[] = [];
  let before = new Set<string>();
  for (const date of days) {
    const monday = mondayOf(date);
    let week = weeks[weeks.length - 1];
    if (week?.monday !== monday) {
      week = {
        monday,
        last: date,
        when:
          monday === thisMonday
            ? "cette"
            : monday === addDays(thisMonday, 7)
              ? "prochaine"
              : "autre",
        days: [],
        empty: true,
      };
      weeks.push(week);
    }
    week.last = date;
    const list = (byDay.get(date) ?? []).sort(
      (a, b) => a.startMinutes - b.startMinutes || a.id.localeCompare(b.id),
    );
    const absence = absenceOn(absences, date);
    const free = dayFree({ date, hours, absences, items: list, now });
    if (list.length === 0 && !absence && !free) continue;
    const entries = list.map((item) => ({
      ...item,
      continued:
        item.kind === "chantier" && item.chantierId !== null && before.has(item.chantierId),
    }));
    before = new Set(
      list.flatMap((i) => (i.kind === "chantier" && i.chantierId ? [i.chantierId] : [])),
    );
    if (list.length > 0 || absence) week.empty = false;
    const shown = week.days[week.days.length - 1];
    // Congés : une ligne par semaine suffit, elle dit jusqu'à quand.
    if (
      absence &&
      list.length === 0 &&
      shown?.absence === absence &&
      shown.entries.length === 0 &&
      shown.past === date < today
    ) {
      continue;
    }
    week.days.push({ date, entries, absence, free, past: date < today });
  }
  return weeks;
}

/** Jours fermés sans rien d'inscrit : leur colonne se fait étroite sur l'ordinateur. */
export function quietDays({
  days,
  items,
  hours,
}: {
  days: readonly string[];
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
}): Set<string> {
  const open = hoursOr(hours);
  const busy = new Set(items.map((i) => parisDateTime(new Date(i.start)).date));
  return new Set(days.filter((d) => !busy.has(d) && rangesOn(open, weekdayOf(d)).length === 0));
}

/**
 * Prochain rendez-vous du jour, celui en cours compris : le seul mis en avant (heure de départ,
 * itinéraire). Ni les créneaux proposés, ni les plages du téléphone.
 */
export function nextAgendaItem<T extends AgendaItem>(items: readonly T[], now: Date): T | null {
  const today = parisDateTime(now).date;
  const at = now.getTime();
  return (
    [...items]
      .sort((a, b) => a.start.localeCompare(b.start))
      .find(
        (i) =>
          i.kind !== "propose" &&
          i.kind !== "occupe" &&
          parisDateTime(new Date(i.start)).date === today &&
          new Date(i.start).getTime() + i.durationMinutes * 60_000 > at,
      ) ?? null
  );
}

/** Première heure à proposer pour un ajout ce jour-là : la première plage libre, sinon l'ouverture. */
export function firstFreeStart({
  date,
  hours,
  absences,
  items,
  now,
}: {
  date: string;
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  items: readonly AgendaItem[];
  now: Date;
}): number {
  const free = dayFree({ date, hours, absences, items, now });
  if (free?.ranges[0]) return timeToMinutes(free.ranges[0].start);
  const at = parisDateTime(now);
  const opening = timeToMinutes(dayHours(hours, date).start);
  if (date !== at.date) return opening;
  return Math.min(Math.max(Math.ceil(at.minutes / 60) * 60, opening), 21 * 60);
}

/** Journée de travail d'un jour, du début de la première plage à la fin de la dernière. */
export function dayHours(hours: readonly HoursRange[], date: string): FreeRange {
  const open = hoursOr(hours);
  const own = rangesOn(open, weekdayOf(date));
  // Jour fermé : les heures du premier jour travaillé de la semaine.
  const ranges = own.length > 0 ? own : rangesOn(open, open[0]?.weekday ?? 1);
  return {
    start: ranges[0]?.start.slice(0, 5) ?? "08:00",
    end: ranges[ranges.length - 1]?.end.slice(0, 5) ?? "17:00",
  };
}
