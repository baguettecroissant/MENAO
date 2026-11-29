/**
 * Vue mois, remplissage et jours libres de l'agenda (F-200). Dates AAAA-MM-JJ à Paris ; les
 * créneaux proposés au client ne comptent pas comme occupés (il n'a pas encore choisi).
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

const counts = (item: AgendaItem) => item.kind !== "propose";

/** Minutes occupées de chaque jour (plages [début, fin) en minutes depuis minuit, fusionnées). */
function busyByDay(items: readonly AgendaItem[]): Map<string, [number, number][]> {
  const byDay = new Map<string, [number, number][]>();
  for (const item of items.filter(counts)) {
    const { date, minutes } = parisDateTime(new Date(item.start));
    const list = byDay.get(date) ?? [];
    list.push([minutes, Math.min(24 * 60, minutes + item.durationMinutes)]);
    byDay.set(date, list);
  }
  for (const [date, list] of byDay) {
    list.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const [s, e] of list) {
      const last = merged[merged.length - 1];
      if (last && s <= last[1]) last[1] = Math.max(last[1], e);
      else merged.push([s, e]);
    }
    byDay.set(date, merged);
  }
  return byDay;
}

/**
 * Part du temps de travail de la semaine déjà occupée : éléments inscrits (fusionnés) comptés dans
 * les horaires des jours travaillés, hors absences.
 */
export function weekFill({
  monday,
  hours,
  absences,
  items,
}: {
  monday: string;
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  items: readonly AgendaItem[];
}): { busyMinutes: number; workMinutes: number; percent: number } {
  const busy = busyByDay(items);
  let workMinutes = 0;
  let busyMinutes = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    if (absenceOn(absences, date)) continue;
    for (const r of rangesOn(hours, weekdayOf(date))) {
      const [rs, re] = [timeToMinutes(r.start), timeToMinutes(r.end)];
      workMinutes += re - rs;
      for (const [s, e] of busy.get(date) ?? []) {
        busyMinutes += Math.max(0, Math.min(e, re) - Math.max(s, rs));
      }
    }
  }
  const percent =
    workMinutes > 0 ? Math.min(100, Math.round((busyMinutes / workMinutes) * 100)) : 0;
  return { busyMinutes, workMinutes, percent };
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
  const busy = busyByDay(items);
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (rangesOn(ranges, weekdayOf(date)).length === 0 || absenceOn(absences, date)) continue;
    if ((busy.get(date) ?? []).length === 0) out.push(date);
  }
  return out;
}
