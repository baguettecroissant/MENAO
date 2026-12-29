/**
 * Indisponibilités posées depuis la vue Mois de l'agenda (F-469, ADR 0632) : des jours choisis au
 * calendrier deviennent des absences (journées entières) ou des créneaux bloqués (demi-journées),
 * et un jour rendu disponible coupe l'absence qui le couvrait. Dates AAAA-MM-JJ à Paris.
 */
import {
  AGENDA_MAX_DAYS_AHEAD,
  SUGGESTED_HOURS,
  absenceOn,
  addDays,
  rangesOn,
  timeToMinutes,
  weekdayOf,
  type Absence,
  type HoursRange,
} from "./agenda";

const NOON = 13 * 60;

export const DAY_PARTS = ["journee", "matin", "apres_midi"] as const;
export type DayPart = (typeof DAY_PARTS)[number];

export type StoredAbsence = Absence & { id: string };
export type DayOffSlot = { date: string; start: string; end: string; label: string | null };
export type StoredDayOffSlot = DayOffSlot & { id: string };

/** Ce qu'il faut retirer puis ajouter ; l'inverse d'un changement en est un autre (« Annuler »). */
export type DaysOffChange = {
  removeAbsences: StoredAbsence[];
  addAbsences: Absence[];
  removeSlots: StoredDayOffSlot[];
  addSlots: DayOffSlot[];
};

const NOTHING: DaysOffChange = {
  removeAbsences: [],
  addAbsences: [],
  removeSlots: [],
  addSlots: [],
};

/** Un jour se choisit d'aujourd'hui à un an. */
export const canPickDay = (date: string, today: string) =>
  date >= today && date <= addDays(today, AGENDA_MAX_DAYS_AHEAD);

/** Tous les jours entre deux dates, dans l'ordre, quel que soit le sens du geste. */
export function daysBetweenIncluded(a: string, b: string): string[] {
  const [first, last] = a <= b ? [a, b] : [b, a];
  const days: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Jours choisis après avoir touché `date` : ajouté, ou retiré s'il l'était déjà. */
export const togglePickedDay = (picked: readonly string[], date: string): string[] =>
  picked.includes(date) ? picked.filter((d) => d !== date) : [...picked, date].sort();

/** Jours qui se suivent, réunis en périodes. */
export function dayRuns(days: readonly string[]): { startsOn: string; endsOn: string }[] {
  const runs: { startsOn: string; endsOn: string }[] = [];
  for (const day of [...new Set(days)].sort()) {
    const last = runs[runs.length - 1];
    if (last && addDays(last.endsOn, 1) === day) last.endsOn = day;
    else runs.push({ startsOn: day, endsOn: day });
  }
  return runs;
}

/** Heures d'une demi-journée, d'après les horaires de l'artisan (sinon ceux proposés au départ). */
export function halfDayRange(
  hours: readonly HoursRange[],
  date: string,
  part: Exclude<DayPart, "journee">,
): { start: string; end: string } {
  const inPart = (list: readonly HoursRange[]) =>
    list.filter((r) => timeToMinutes(r.start) < NOON === (part === "matin"));
  const own = inPart(rangesOn(hours, weekdayOf(date)));
  const ranges = own.length > 0 ? own : inPart(rangesOn(SUGGESTED_HOURS, 1));
  return {
    start: ranges[0]?.start.slice(0, 5) ?? "08:00",
    end: ranges[ranges.length - 1]?.end.slice(0, 5) ?? "12:00",
  };
}

/** Rendre les jours choisis indisponibles ; ceux qui le sont déjà ne bougent pas. */
export function blockDays({
  days,
  part,
  label,
  absences,
  hours,
}: {
  days: readonly string[];
  part: DayPart;
  label: string | null;
  absences: readonly Absence[];
  hours: readonly HoursRange[];
}): DaysOffChange {
  const motif = label?.trim() || null;
  const free = days.filter((d) => !absenceOn(absences, d));
  if (part === "journee") {
    return { ...NOTHING, addAbsences: dayRuns(free).map((r) => ({ ...r, label: motif })) };
  }
  return {
    ...NOTHING,
    addSlots: [...new Set(free)]
      .sort()
      .map((date) => ({ date, ...halfDayRange(hours, date, part), label: motif })),
  };
}

/** Rendre les jours choisis disponibles : l'absence qui les couvre est retirée ou coupée. */
export function freeUpDays({
  days,
  absences,
  today,
}: {
  days: readonly string[];
  absences: readonly StoredAbsence[];
  today: string;
}): DaysOffChange {
  const chosen = new Set(days);
  const touched = absences.filter((a) => days.some((d) => a.startsOn <= d && d <= a.endsOn));
  return {
    ...NOTHING,
    removeAbsences: touched,
    addAbsences: touched.flatMap((a) =>
      dayRuns(daysBetweenIncluded(a.startsOn, a.endsOn).filter((d) => !chosen.has(d)))
        // Une période finie ne s'enregistre plus.
        .filter((r) => r.endsOn >= today)
        .map((r) => ({ ...r, label: a.label ?? null })),
    ),
  };
}

export const isEmptyChange = (c: DaysOffChange) =>
  c.removeAbsences.length + c.addAbsences.length + c.removeSlots.length + c.addSlots.length === 0;

/** Enregistrements unitaires, fournis par le site ou par l'appli. */
export type DaysOffStore = {
  addAbsence: (a: Absence) => Promise<{ id: string } | { error: string }>;
  deleteAbsence: (id: string) => Promise<{ error: string | null }>;
  addSlot: (s: DayOffSlot) => Promise<{ id: string } | { error: string }>;
  deleteSlot: (id: string) => Promise<{ error: string | null }>;
};

/**
 * Enregistre un changement. Tout ou rien : au premier refus, ce qui vient d'être fait est défait.
 * Rend de quoi l'annuler.
 */
export async function applyDaysOff(
  change: DaysOffChange,
  store: DaysOffStore,
): Promise<{ error: string | null; undo: DaysOffChange }> {
  const undo: DaysOffChange = {
    removeAbsences: [],
    addAbsences: [],
    removeSlots: [],
    addSlots: [],
  };
  const run = async (): Promise<string | null> => {
    for (const a of change.removeAbsences) {
      const { error } = await store.deleteAbsence(a.id);
      if (error) return error;
      undo.addAbsences.push({ startsOn: a.startsOn, endsOn: a.endsOn, label: a.label ?? null });
    }
    for (const { id, ...slot } of change.removeSlots) {
      const { error } = await store.deleteSlot(id);
      if (error) return error;
      undo.addSlots.push(slot);
    }
    for (const a of change.addAbsences) {
      const added = await store.addAbsence(a);
      if ("error" in added) return added.error;
      undo.removeAbsences.push({ ...a, id: added.id });
    }
    for (const s of change.addSlots) {
      const added = await store.addSlot(s);
      if ("error" in added) return added.error;
      undo.removeSlots.push({ ...s, id: added.id });
    }
    return null;
  };
  const error = await run();
  if (error && !isEmptyChange(undo)) {
    for (const a of undo.removeAbsences) await store.deleteAbsence(a.id);
    for (const s of undo.removeSlots) await store.deleteSlot(s.id);
    for (const a of undo.addAbsences) await store.addAbsence(a);
    for (const s of undo.addSlots) await store.addSlot(s);
  }
  return { error, undo };
}
