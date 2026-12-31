/**
 * Pose et modification depuis l'agenda (F-491) : les jours d'un chantier du premier au dernier, sans
 * les jours fériés ni les congés, et une série « chaque semaine » qui garde son premier jour. Mêmes
 * règles sur le site et dans l'application.
 */
import {
  absenceOn,
  type Absence,
  addDays,
  type AgendaItem,
  BLOCKED_REPEAT_MAX_DAYS,
  daysBetween,
  type HoursRange,
  rangesOn,
  slotConflicts,
  slotWarnings,
  weekdayOf,
} from "./agenda";
import { parisLocalToDate } from "./appointment";
import { isPublicHoliday } from "./public-holidays";

/** Jours de travaux à venir par chantier, comme en base. */
export const WORK_DAYS_MAX = 120;
/** `artisan_plan_work_days` en prend 60 par appel : au-delà, plusieurs appels. */
export const WORK_DAYS_PER_CALL = 60;

export type WorkDaysPlan = {
  days: string[];
  /** Jours travaillés laissés de côté. */
  holidays: string[];
  absent: string[];
};

/**
 * Jours de travaux de `from` à `to` : jours travaillés, hors fériés et congés. Le premier jour est
 * toujours gardé : l'artisan l'a choisi, un avertissement le dit s'il tombe mal.
 */
export function workDaysPlan({
  from,
  to,
  hours,
  absences,
}: {
  from: string;
  to: string;
  hours: readonly HoursRange[];
  absences: readonly Absence[];
}): WorkDaysPlan {
  const plan: WorkDaysPlan = { days: [from], holidays: [], absent: [] };
  const count = Math.min(daysBetween(from, to), BLOCKED_REPEAT_MAX_DAYS);
  for (let i = 1; i <= count; i++) {
    const day = addDays(from, i);
    if (hours.length > 0 && rangesOn(hours, weekdayOf(day)).length === 0) continue;
    if (isPublicHoliday(day)) plan.holidays.push(day);
    else if (absenceOn(absences, day)) plan.absent.push(day);
    else plan.days.push(day);
  }
  return plan;
}

/** Jours à enregistrer, par appels de soixante. */
export function workDayBatches(days: readonly string[]): string[][] {
  const batches: string[][] = [];
  for (let i = 0; i < days.length; i += WORK_DAYS_PER_CALL) {
    batches.push(days.slice(i, i + WORK_DAYS_PER_CALL));
  }
  return batches;
}

export type DaysCheck<T> = {
  absence: boolean;
  outside: boolean;
  /** Jours déjà pris, avec ce qui est prévu. */
  conflicts: { date: string; busy: T[] }[];
};

/** Avertissements de tous les jours choisis, à la même heure : le jour pris est nommé. */
export function checkDays<T extends { start: string | Date; durationMinutes: number }>({
  days,
  start,
  durationMinutes,
  hours,
  absences,
  busy,
  workDay = false,
}: {
  days: readonly string[];
  /** HH:MM, heure de Paris. */
  start: string;
  durationMinutes: number;
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  busy: readonly T[];
  workDay?: boolean;
}): DaysCheck<T> {
  const check: DaysCheck<T> = { absence: false, outside: false, conflicts: [] };
  for (const date of days) {
    const at = parisLocalToDate(date, start);
    const found = slotWarnings({ start: at, durationMinutes, hours, absences, busy, workDay });
    if (found.includes("absence")) check.absence = true;
    if (found.includes("hors_horaires")) check.outside = true;
    if (found.includes("conflit")) {
      check.conflicts.push({ date, busy: slotConflicts(at, durationMinutes, busy) });
    }
  }
  return check;
}

/**
 * Série « chaque semaine » modifiée depuis l'une de ses semaines : elle garde son premier jour, au
 * jour de la semaine choisi ; depuis son premier jour, c'est lui qui change. Les jours retirés un à
 * un le restent. Prolongée au-delà d'un an, son début avance (limite d'un an en base).
 */
export function seriesEdit({
  first,
  occurrence,
  date,
  until,
  skipped = [],
}: {
  /** Premier jour actuel de la série. */
  first: string;
  /** Jour ouvert dans l'agenda, et le jour choisi à sa place. */
  occurrence: string;
  date: string;
  until: string;
  /** Jours retirés de la série. */
  skipped?: readonly string[];
}): { date: string; skip: string[] } {
  // Du mardi au jeudi : + 2 ; du lundi au dimanche d'avant : − 1.
  const shift = (((daysBetween(occurrence, date) % 7) + 10) % 7) - 3;
  let start = occurrence === first ? date : addDays(first, shift);
  const over = daysBetween(start, until) - BLOCKED_REPEAT_MAX_DAYS;
  if (over > 0) start = addDays(start, Math.ceil(over / 7) * 7);
  const skip =
    shift === 0
      ? []
      : skipped.map((d) => addDays(d, shift)).filter((d) => d >= start && d <= until);
  return { date: start, skip };
}

/** Une visite se déplace tant que le devis n'est pas parti et qu'elle n'est pas passée. */
export function canMoveItem(
  item: Pick<AgendaItem, "kind" | "start">,
  chantierStatus: string | null | undefined,
  now: Date,
): boolean {
  if (item.kind === "chantier" || item.kind === "creneau") return true;
  if (item.kind !== "visite") return false;
  return (
    (chantierStatus ?? "rdv_planifie") === "rdv_planifie" &&
    new Date(item.start).getTime() > now.getTime()
  );
}

const list = (parts: readonly string[]) => parts.join(" et ");

/** Textes du formulaire de l'agenda, les mêmes sur le site et dans l'application. */
export const AGENDA_EDITOR_TEXTS = {
  tooManyDays: `Un chantier se pose sur ${WORK_DAYS_MAX} jours au plus : choisissez une fin plus proche, puis ajoutez la suite.`,
  /** « Mardi 20 janvier : déjà prévu, Visite Leroy · 9h00. » */
  busyDay: (day: string, what: string) =>
    `${day.charAt(0).toUpperCase()}${day.slice(1)} : déjà prévu, ${what}.`,
  moreBusyDays: (n: number) =>
    n === 1 ? "Et un autre jour déjà pris." : `Et ${n} autres jours déjà pris.`,
  /** « Sans 2 jours fériés et 3 jours d'absence. » */
  leftOut: (holidays: number, absent: number) =>
    `Sans ${list([
      ...(holidays > 0 ? [holidays === 1 ? "1 jour férié" : `${holidays} jours fériés`] : []),
      ...(absent > 0 ? [absent === 1 ? "1 jour d'absence" : `${absent} jours d'absence`] : []),
    ])}.`,
  wholeSeries: "Toute la série est modifiée, semaines passées comprises.",
  clientOffMenao: "Ce client n'est pas sur MENAO : prévenez-le vous-même.",
  savedUnnotified: "C'est noté, mais le client n'a pas pu être prévenu : écrivez-lui.",
};

/** Textes de la fiche : retirer un jour, une série, et une visite qui ne bouge plus. */
export const AGENDA_REMOVE_TEXTS = {
  removeDayTitle: "Retirer ce jour de travaux ?",
  removeSeriesTitle: "Supprimer toute la série ?",
  removeSeriesText: "Toutes les semaines disparaissent de votre agenda, passées et à venir.",
  removeNotify: "Prévenir le client de ses nouvelles dates",
  removeKeep: "Garder",
  removeConfirm: "Retirer",
  removeConfirmSeries: "Supprimer la série",
  deletedUnnotified: "Jour retiré, mais le client n'a pas pu être prévenu : écrivez-lui.",
  restored: "Remis dans votre agenda.",
  visitFixed: "Le devis est déjà en route : cette visite ne se déplace plus.",
};
