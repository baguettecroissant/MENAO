/**
 * Vue mois et jours libres de l'agenda (F-200). Dates AAAA-MM-JJ à Paris ; les
 * créneaux proposés au client ne comptent pas comme occupés (il n'a pas encore choisi).
 */
import {
  SUGGESTED_HOURS,
  absenceOn,
  addDays,
  mondayOf,
  parisDateTime,
  rangesOn,
  weekdayOf,
  type Absence,
  type AgendaItem,
  type HoursRange,
} from "./agenda";

/** Premier jour du mois. */
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;

/** Premier jour du mois décalé de `months` mois. */
export function shiftMonth(date: string, months: number): string {
  const index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

/** Semaines (lundi → dimanche) qui couvrent le mois de `date`. */
export function monthWeeks(date: string): string[][] {
  const first = monthStart(date);
  const next = shiftMonth(date, 1);
  const weeks: string[][] = [];
  for (let monday = mondayOf(first); monday < next; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  }
  return weeks;
}

/**
 * Jours travaillés sans rien d'inscrit (hors absences), à partir de `from` sur `days` jours. Sans
 * horaires renseignés, les horaires proposés au départ servent de base.
 */
export function freeDays({
  from,
  days,
  hours,
  absences,
  items,
}: {
  from: string;
  days: number;
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  items: readonly AgendaItem[];
}): string[] {
  const ranges = hours.length > 0 ? hours : SUGGESTED_HOURS;
  const busy = new Set(
    items.filter((i) => i.kind !== "propose").map((i) => parisDateTime(new Date(i.start)).date),
  );
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (rangesOn(ranges, weekdayOf(date)).length === 0 || absenceOn(absences, date)) continue;
    if (!busy.has(date)) out.push(date);
  }
  return out;
}
