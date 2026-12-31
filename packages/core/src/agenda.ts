/**
 * Agenda et disponibilités de l'artisan (F-44, F-18) : horaires de travail, absences (congés,
 * fermetures), créneaux bloqués, statut de disponibilité, créneaux de rendez-vous suggérés et
 * avertissements à la saisie. Dates AAAA-MM-JJ et heures HH:MM à Paris ; jours de la semaine de
 * 1 (lundi) à 7 (dimanche), comme en base (isodow). Mêmes contrôles en base.
 */
import { APPOINTMENT_DURATION_MINUTES, isValidDate, parisLocalToDate } from "./appointment";
import { isPublicHoliday } from "./public-holidays";

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** Plage de travail d'un jour de la semaine. */
export type HoursRange = { weekday: Weekday; start: string; end: string };
/** Absence sur des journées entières, bornes incluses. */
export type Absence = { startsOn: string; endsOn: string; label?: string | null };
/** Rendez-vous, démarrage ou créneau bloqué déjà inscrit à l'agenda. */
export type BusySlot = { start: string | Date; durationMinutes: number };

export const MAX_RANGES_PER_DAY = 3;
export const AGENDA_LABEL_MAX_LENGTH = 80;
/** Une absence dure au plus un an et commence au plus un an à l'avance. */
export const ABSENCE_MAX_DAYS = 365;
export const AGENDA_MAX_DAYS_AHEAD = 365;

/** Horaires proposés au départ : du lundi au vendredi, 8 h – 12 h et 13 h 30 – 17 h 30. */
export const SUGGESTED_HOURS: readonly HoursRange[] = ([1, 2, 3, 4, 5] as const).flatMap(
  (weekday) => [
    { weekday, start: "08:00", end: "12:00" },
    { weekday, start: "13:30", end: "17:30" },
  ],
);

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DAY_MS = 86_400_000;
const NOON = 12 * 60;
const PARIS = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Paris",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export const timeToMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

const pad = (n: number) => String(n).padStart(2, "0");
export const minutesToTime = (minutes: number) =>
  `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

const dayNumber = (date: string) =>
  Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const fromDayNumber = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, days: number) =>
  fromDayNumber(dayNumber(date) + days * DAY_MS);
/** Nombre de jours de `from` à `to` (négatif si `to` est avant). */
export const daysBetween = (from: string, to: string) =>
  Math.round((dayNumber(to) - dayNumber(from)) / DAY_MS);

function addMonths(date: string, months: number): string {
  const [y, m, d] = [
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1 + months,
    Number(date.slice(8, 10)),
  ];
  // Le 31 janvier plus un mois donne le dernier jour de février.
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fromDayNumber(Date.UTC(y, m, Math.min(d, lastDay)));
}

export const weekdayOf = (date: string): Weekday =>
  (((new Date(dayNumber(date)).getUTCDay() + 6) % 7) + 1) as Weekday;
export const mondayOf = (date: string) => addDays(date, 1 - weekdayOf(date));
/** Les sept dates (lundi → dimanche) de la semaine qui contient `date`. */
export const weekDates = (date: string) => {
  const monday = mondayOf(date);
  return WEEKDAYS.map((d) => addDays(monday, d - 1));
};

/** Date et heure (en minutes depuis minuit) d'un instant, à Paris. */
export function parisDateTime(at: Date): { date: string; minutes: number } {
  const parts = PARIS.formatToParts(at);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

// ---------------------------------------------------------------------------
// Horaires de travail
// ---------------------------------------------------------------------------

export type HoursError = "format" | "ordre" | "chevauchement" | "trop_de_plages";

/** Plages du jour, dans l'ordre. */
export function rangesOn(hours: readonly HoursRange[], weekday: Weekday): HoursRange[] {
  return hours.filter((h) => h.weekday === weekday).sort((a, b) => a.start.localeCompare(b.start));
}

/** Plages valides : heures HH:MM, début avant la fin, trois plages par jour au plus, disjointes. */
export function hoursErrors(hours: readonly HoursRange[]): HoursError | null {
  if (
    hours.some(
      (h) =>
        !Number.isInteger(h.weekday) ||
        h.weekday < 1 ||
        h.weekday > 7 ||
        !TIME.test(h.start) ||
        !TIME.test(h.end),
    )
  ) {
    return "format";
  }
  if (hours.some((h) => h.start >= h.end)) return "ordre";
  for (const weekday of WEEKDAYS) {
    const ranges = rangesOn(hours, weekday);
    if (ranges.length > MAX_RANGES_PER_DAY) return "trop_de_plages";
    if (ranges.some((r, i) => i > 0 && r.start < (ranges[i - 1]?.end ?? ""))) {
      return "chevauchement";
    }
  }
  return null;
}

/** Le créneau (minutes depuis minuit) tient-il dans une plage de travail de ce jour ? */
export function withinHours(
  hours: readonly HoursRange[],
  date: string,
  startMinutes: number,
  endMinutes: number,
): boolean {
  return rangesOn(hours, weekdayOf(date)).some(
    (h) => timeToMinutes(h.start) <= startMinutes && endMinutes <= timeToMinutes(h.end),
  );
}

// ---------------------------------------------------------------------------
// Absences et statut
// ---------------------------------------------------------------------------

export type AbsenceError = "invalide" | "ordre" | "passee" | "trop_longue" | "trop_loin";

export function absenceError(startsOn: string, endsOn: string, today: string): AbsenceError | null {
  if (!isValidDate(startsOn) || !isValidDate(endsOn)) return "invalide";
  if (endsOn < startsOn) return "ordre";
  if (endsOn < today) return "passee";
  if (daysBetween(startsOn, endsOn) + 1 > ABSENCE_MAX_DAYS) return "trop_longue";
  if (daysBetween(today, startsOn) > AGENDA_MAX_DAYS_AHEAD) return "trop_loin";
  return null;
}

/** Absence qui couvre la date (bornes incluses). */
export function absenceOn<A extends Absence>(absences: readonly A[], date: string): A | null {
  return absences.find((a) => a.startsOn <= date && date <= a.endsOn) ?? null;
}

export type AvailabilityStatus =
  | { kind: "pause" }
  | { kind: "conges"; until: string; label: string | null }
  | { kind: "a_partir_du"; date: string }
  | { kind: "disponible" };

/**
 * Statut affiché à l'artisan : en pause, en congés (absences qui se suivent réunies), nouveaux
 * chantiers à partir d'une date, ou disponible. Pause et congés le retirent des recherches.
 */
export function availabilityStatus({
  paused,
  availableFrom,
  absences,
  today,
}: {
  paused: boolean;
  availableFrom: string | null;
  absences: readonly Absence[];
  today: string;
}): AvailabilityStatus {
  if (paused) return { kind: "pause" };
  const current = absenceOn(absences, today);
  if (current) {
    let until = current.endsOn;
    for (;;) {
      const next = absences.find((a) => a.startsOn <= addDays(until, 1) && a.endsOn > until);
      if (!next) break;
      until = next.endsOn;
    }
    return { kind: "conges", until, label: current.label ?? null };
  }
  if (availableFrom && availableFrom > today) return { kind: "a_partir_du", date: availableFrom };
  return { kind: "disponible" };
}

export type AvailableFromChoice = "maintenant" | "semaine" | "deux_semaines" | "mois";

/** Raccourcis de « Nouveaux chantiers à partir du » : maintenant, dans 1 ou 2 semaines, dans 1 mois. */
export function availableFromChoices(
  today: string,
): { key: AvailableFromChoice; date: string | null }[] {
  return [
    { key: "maintenant", date: null },
    { key: "semaine", date: addDays(today, 7) },
    { key: "deux_semaines", date: addDays(today, 14) },
    { key: "mois", date: addMonths(today, 1) },
  ];
}

// ---------------------------------------------------------------------------
// Créneaux bloqués, rendez-vous suggérés et avertissements
// ---------------------------------------------------------------------------

export type BlockedSlotError = "invalide" | "ordre" | "passe" | "trop_loin";

/** Créneau bloqué sur une journée : heures valides, début avant la fin, pas encore terminé. */
export function blockedSlotError(
  date: string,
  start: string,
  end: string,
  now: Date,
): BlockedSlotError | null {
  if (!isValidDate(date) || !TIME.test(start) || !TIME.test(end)) return "invalide";
  if (end <= start) return "ordre";
  if (parisLocalToDate(date, end).getTime() <= now.getTime()) return "passe";
  if (parisLocalToDate(date, start).getTime() > now.getTime() + AGENDA_MAX_DAYS_AHEAD * DAY_MS) {
    return "trop_loin";
  }
  return null;
}

/** Éléments de l'agenda qui chevauchent le créneau (pour les nommer dans l'avertissement). */
export function slotConflicts<T extends BusySlot>(
  start: Date,
  durationMinutes: number,
  busy: readonly T[],
): T[] {
  const from = start.getTime();
  const to = from + durationMinutes * 60_000;
  return busy.filter((b) => {
    const bStart = new Date(b.start).getTime();
    return bStart < to && from < bStart + b.durationMinutes * 60_000;
  });
}

export type SlotWarning = "hors_horaires" | "absence" | "conflit";

/**
 * Durée contrôlée pour un démarrage de chantier (F-268, P2-36) : seule l'heure d'arrivée compte
 * (dans les horaires, pas pendant un autre élément) ; la durée d'un rendez-vous n'a pas de sens
 * ici (11 h 30 était signalé « en dehors des horaires » pour une matinée finissant à midi).
 */
export const START_CHECK_MINUTES = 0;

/** Une seule plage par jour, de l'ouverture à la fermeture. */
function wholeDays(hours: readonly HoursRange[]): HoursRange[] {
  const days = new Map<Weekday, HoursRange>();
  for (const h of hours) {
    const day = days.get(h.weekday);
    days.set(h.weekday, {
      weekday: h.weekday,
      start: day && day.start < h.start ? day.start : h.start,
      end: day && day.end > h.end ? day.end : h.end,
    });
  }
  return [...days.values()];
}

/**
 * Avertissements (non bloquants) pour un rendez-vous : pendant une absence, hors des horaires
 * de travail (s'ils sont renseignés), ou en même temps qu'un autre élément de l'agenda.
 */
export function slotWarnings({
  start,
  durationMinutes,
  hours,
  absences,
  busy,
  workDay = false,
}: {
  start: Date;
  durationMinutes: number;
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  busy: readonly BusySlot[];
  /** Journée de travaux (F-451) : passer par la pause de midi n'est pas sortir des horaires. */
  workDay?: boolean;
}): SlotWarning[] {
  const { date, minutes } = parisDateTime(start);
  const warnings: SlotWarning[] = [];
  const open = workDay ? wholeDays(hours) : hours;
  if (absenceOn(absences, date)) warnings.push("absence");
  else if (hours.length > 0 && !withinHours(open, date, minutes, minutes + durationMinutes)) {
    warnings.push("hors_horaires");
  }
  if (slotConflicts(start, durationMinutes, busy).length > 0) warnings.push("conflit");
  return warnings;
}

/**
 * Créneaux de rendez-vous proposés : jours travaillés hors absences et jours fériés, sans
 * chevauchement avec l'agenda, au moins deux heures plus tard ; au plus un le matin et un l'après-midi, par pas de
 * 30 minutes. Sans horaires renseignés, les horaires proposés au départ servent de base.
 */
export function suggestSlots({
  hours,
  absences,
  busy,
  now,
  count = 4,
  durationMinutes = APPOINTMENT_DURATION_MINUTES,
  horizonDays = 21,
  preferFree = false,
}: {
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  busy: readonly BusySlot[];
  now: Date;
  count?: number;
  durationMinutes?: number;
  horizonDays?: number;
  /** Jours sans rien d'inscrit d'abord, dans la semaine qui vient (F-203). */
  preferFree?: boolean;
}): Date[] {
  if (preferFree) {
    const candidates = suggestSlots({
      hours,
      absences,
      busy,
      now,
      count: count * 4,
      durationMinutes,
      horizonDays,
    });
    return preferFreeDays(candidates, busy, count, now);
  }
  const ranges = hours.length > 0 ? hours : SUGGESTED_HOURS;
  const earliest = now.getTime() + 2 * 60 * 60_000;
  const today = parisDateTime(now).date;
  const out: Date[] = [];
  for (let i = 0; i <= horizonDays && out.length < count; i++) {
    const date = addDays(today, i);
    // Jour férié : jamais proposé d'office, l'artisan peut toujours le choisir lui-même.
    if (absenceOn(absences, date) || isPublicHoliday(date)) continue;
    const starts = rangesOn(ranges, weekdayOf(date)).flatMap((r) => {
      const list: number[] = [];
      for (let m = timeToMinutes(r.start); m + durationMinutes <= timeToMinutes(r.end); m += 30) {
        list.push(m);
      }
      return list;
    });
    for (const [from, to] of [
      [0, NOON],
      [NOON, 24 * 60],
    ] as const) {
      if (out.length >= count) break;
      for (const m of starts) {
        if (m < from || m >= to) continue;
        const start = parisLocalToDate(date, minutesToTime(m));
        if (start.getTime() < earliest || slotConflicts(start, durationMinutes, busy).length > 0) {
          continue;
        }
        out.push(start);
        break;
      }
    }
  }
  return out;
}

/** Jours libres recherchés en priorité dans les 7 jours qui viennent (F-203). */
export const FREE_DAYS_WINDOW = 7;

/**
 * Créneaux retenus parmi des candidats triés : d'abord ceux des jours sans rien d'inscrit dans les
 * 7 jours qui viennent, puis les plus proches ; rendus dans l'ordre des dates.
 */
export function preferFreeDays(
  slots: readonly Date[],
  busy: readonly { start: string | Date; durationMinutes: number }[],
  count: number,
  now: Date,
): Date[] {
  const busyDays = new Set(busy.map((b) => parisDateTime(new Date(b.start)).date));
  const limit = addDays(parisDateTime(now).date, FREE_DAYS_WINDOW);
  const sorted = [...slots].sort((a, b) => a.getTime() - b.getTime());
  const free = sorted.filter((s) => {
    const d = parisDateTime(s).date;
    return d <= limit && !busyDays.has(d);
  });
  const chosen = [...free, ...sorted.filter((s) => !free.includes(s))].slice(0, count);
  return chosen.sort((a, b) => a.getTime() - b.getTime());
}

// ---------------------------------------------------------------------------
// Éléments de l'agenda
// ---------------------------------------------------------------------------

/**
 * « occupe » : plage occupée lue dans le calendrier du téléphone (ADR 0203), sans détail.
 * « chantier » : jour de travaux d'un chantier (F-200) ; « propose » : créneau proposé au client,
 * qui n'a pas encore choisi (ADR 0222).
 */
export type AgendaItemKind = "visite" | "demarrage" | "chantier" | "creneau" | "propose" | "occupe";

/** Élément horaire de l'agenda (F-44, F-200). */
export type AgendaItem = {
  id: string;
  kind: AgendaItemKind;
  /** Instant ISO. */
  start: string;
  durationMinutes: number;
  /** Titre du chantier ou de la demande, ou motif du créneau bloqué. */
  title: string | null;
  /** Commune du chantier ou de la demande, ou lieu du créneau. */
  place: string | null;
  chantierId: string | null;
  /** Jour de travaux : rang et nombre de jours du chantier (« J2/3 »). */
  workDay?: { index: number; count: number };
  /** Créneau proposé : demande concernée. */
  requestId?: string;
  /** Créneau répété chaque semaine : identifiant du créneau d'origine et dernier jour. */
  seriesId?: string;
  repeatUntil?: string;
  /** Créneau que le patron garde pour lui : l'équipe ne le voit pas (F-493). */
  prive?: boolean;
  /** Visite : rendez-vous en base (« Annuler la visite » depuis l'agenda, F-333). */
  appointmentId?: string;
  /** Visite : réponse du client au rappel de la veille (F-333). */
  confirmation?: VisitConfirmation;
};

/**
 * Réponse du client au rappel de la veille (F-333, ADR 0516) : « Confirmé », « À décaler », ou
 * « En attente » une fois le rappel parti sans réponse.
 */
export type VisitConfirmation = "confirme" | "a_decaler" | "en_attente";

/**
 * Motifs d'une visite annulée depuis l'agenda (F-333), en un toucher : même liste que
 * `artisan_cancel_visit(p_appointment, p_reason)` en base.
 */
export const VISIT_CANCEL_REASONS = ["empechement", "meteo", "client", "autre"] as const;
export type VisitCancelReason = (typeof VISIT_CANCEL_REASONS)[number];

/** Code du lien de confirmation du rappel (/r/<code>, F-333) : 16 caractères aléatoires. */
export const VISIT_CONFIRMATION_CODE = /^[A-Za-z0-9_-]{16}$/;
/** Réponses possibles du client au rappel, sans connexion. */
export const VISIT_ANSWERS = ["confirme", "a_decaler"] as const;
export type VisitAnswer = (typeof VISIT_ANSWERS)[number];

/** Pastille de la visite : rien tant que le rappel n'est pas parti et sans réponse. */
export function visitConfirmation(
  clientConfirmation: string | null | undefined,
  reminderSentAt: string | null | undefined,
): VisitConfirmation | null {
  if (clientConfirmation === "confirme" || clientConfirmation === "a_decaler") {
    return clientConfirmation;
  }
  return reminderSentAt ? "en_attente" : null;
}

/**
 * Choix « visite » d'un chantier « Mes clients » (hors MENAO, F-323) dans la liste des demandes
 * de l'agenda : préfixe de l'identifiant, suivi de l'identifiant du chantier.
 */
export const CLIENT_VISIT_PREFIX = "client:";

/** Plus longue répétition hebdomadaire d'un créneau (même règle en base). */
export const BLOCKED_REPEAT_MAX_DAYS = 365;

const minutesBetween = (startsAt: string, endsAt: string) =>
  Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60_000);

/**
 * Occurrences d'un créneau répété chaque semaine jusqu'à `repeatUntil` (date incluse) qui touchent
 * la période, à la même heure de Paris (changement d'heure compris).
 */
export function weeklyOccurrences(
  startsAt: string,
  endsAt: string,
  repeatUntil: string,
  from: Date,
  to: Date,
): { date: string; start: Date; end: Date }[] {
  const first = parisDateTime(new Date(startsAt));
  const duration = minutesBetween(startsAt, endsAt);
  const out: { date: string; start: Date; end: Date }[] = [];
  const fromDay = parisDateTime(from).date;
  // Première semaine utile : on saute directement aux semaines proches de la période.
  const skip = Math.max(0, Math.floor(daysBetween(first.date, fromDay) / 7) - 1);
  for (let k = skip; k <= Math.ceil(BLOCKED_REPEAT_MAX_DAYS / 7) + 1; k++) {
    const date = addDays(first.date, 7 * k);
    if (date > repeatUntil) break;
    const start = parisLocalToDate(date, minutesToTime(first.minutes));
    if (start.getTime() >= to.getTime()) break;
    const end = new Date(start.getTime() + duration * 60_000);
    if (end.getTime() > from.getTime()) out.push({ date, start, end });
  }
  return out;
}

/**
 * Visites planifiées, jours de travaux (ou démarrage d'un chantier qui n'en a pas), créneaux
 * bloqués (répétés chaque semaine au besoin), créneaux proposés aux clients et plages occupées du
 * téléphone qui touchent la période (chantiers annulés exclus), triés par heure : agenda du site et
 * de l'application. `excludeChantierId` : le rendez-vous en cours de modification.
 */
export function agendaItemsFrom({
  chantiers,
  blocked,
  external = [],
  workSlots = [],
  proposals = [],
  from,
  to,
  excludeChantierId,
}: {
  chantiers: readonly {
    chantierId: string;
    status: string;
    title: string;
    codePostal: string | null;
    villeNom: string | null;
    appointmentAt: string | null;
    /** Durée de la visite (60 minutes si absente). */
    appointmentMinutes?: number | null;
    /** Rendez-vous en base, réponse du client et rappel de la veille (F-333). */
    appointmentId?: string | null;
    clientConfirmation?: string | null;
    reminderSentAt?: string | null;
    startAt: string | null;
  }[];
  blocked: readonly {
    id: string;
    startsAt: string;
    endsAt: string;
    label: string | null;
    place?: string | null;
    /** Répété chaque semaine jusqu'à cette date (incluse). */
    repeatUntil?: string | null;
    /** Jours retirés de la série (« ce jour seulement », F-323), AAAA-MM-JJ. */
    skippedDates?: readonly string[] | null;
    /** Vu du patron seulement (F-493). */
    prive?: boolean | null;
  }[];
  /** Plages occupées du calendrier du téléphone (ADR 0203). */
  external?: readonly { id: string; startsAt: string; endsAt: string }[];
  /** Tous les jours de travaux des chantiers (pour compter « J2/3 »), pas seulement ceux de la période. */
  workSlots?: readonly { id: string; chantierId: string; startsAt: string; endsAt: string }[];
  /** Créneaux proposés aux clients, en attente de leur choix. */
  proposals?: readonly {
    id: string;
    requestId: string;
    slots: readonly string[];
    title: string | null;
    place: string | null;
  }[];
  from: Date;
  to: Date;
  excludeChantierId?: string;
}): AgendaItem[] {
  const startsWithin = (iso: string | null): iso is string => {
    if (!iso) return false;
    const at = new Date(iso).getTime();
    return at >= from.getTime() && at < to.getTime();
  };
  const touches = (startsAt: string, endsAt: string) =>
    new Date(startsAt).getTime() < to.getTime() && new Date(endsAt).getTime() > from.getTime();
  const slotsByChantier = new Map<string, { id: string; startsAt: string; endsAt: string }[]>();
  for (const w of workSlots) {
    const list = slotsByChantier.get(w.chantierId) ?? [];
    list.push(w);
    slotsByChantier.set(w.chantierId, list);
  }
  const items: AgendaItem[] = [];
  for (const c of chantiers) {
    if (c.status === "annule" || c.chantierId === excludeChantierId) continue;
    const place = [c.codePostal, c.villeNom].filter(Boolean).join(" ") || null;
    const base = { title: c.title, place, chantierId: c.chantierId };
    if (startsWithin(c.appointmentAt)) {
      const confirmation = visitConfirmation(c.clientConfirmation, c.reminderSentAt);
      items.push({
        ...base,
        id: `visite-${c.chantierId}`,
        kind: "visite",
        start: c.appointmentAt,
        durationMinutes: c.appointmentMinutes ?? APPOINTMENT_DURATION_MINUTES,
        ...(c.appointmentId ? { appointmentId: c.appointmentId } : {}),
        ...(confirmation ? { confirmation } : {}),
      });
    }
    const days = [...(slotsByChantier.get(c.chantierId) ?? [])].sort((a, b) =>
      a.startsAt.localeCompare(b.startsAt),
    );
    if (days.length === 0) {
      if (startsWithin(c.startAt)) {
        items.push({
          ...base,
          id: `demarrage-${c.chantierId}`,
          kind: "demarrage",
          start: c.startAt,
          durationMinutes: APPOINTMENT_DURATION_MINUTES,
        });
      }
      continue;
    }
    days.forEach((d, i) => {
      if (!touches(d.startsAt, d.endsAt)) return;
      items.push({
        ...base,
        id: `chantier-${d.id}`,
        kind: "chantier",
        start: d.startsAt,
        durationMinutes: minutesBetween(d.startsAt, d.endsAt),
        workDay: { index: i + 1, count: days.length },
      });
    });
  }
  for (const b of blocked) {
    const fields = {
      kind: "creneau" as const,
      title: b.label,
      place: b.place ?? null,
      chantierId: null,
      ...(b.prive ? { prive: true } : {}),
    };
    if (b.repeatUntil) {
      for (const o of weeklyOccurrences(b.startsAt, b.endsAt, b.repeatUntil, from, to)) {
        if (b.skippedDates?.includes(o.date)) continue;
        items.push({
          ...fields,
          id: `${b.id}~${o.date}`,
          start: o.start.toISOString(),
          durationMinutes: minutesBetween(b.startsAt, b.endsAt),
          seriesId: b.id,
          repeatUntil: b.repeatUntil,
        });
      }
      continue;
    }
    items.push({
      ...fields,
      id: b.id,
      start: b.startsAt,
      durationMinutes: minutesBetween(b.startsAt, b.endsAt),
    });
  }
  for (const p of proposals) {
    p.slots.forEach((slot, i) => {
      if (!startsWithin(slot)) return;
      items.push({
        id: `propose-${p.id}-${i}`,
        kind: "propose",
        start: slot,
        durationMinutes: APPOINTMENT_DURATION_MINUTES,
        title: p.title,
        place: p.place,
        chantierId: null,
        requestId: p.requestId,
      });
    });
  }
  for (const e of external) {
    items.push({
      id: `occupe-${e.id}`,
      kind: "occupe",
      start: e.startsAt,
      durationMinutes: minutesBetween(e.startsAt, e.endsAt),
      title: null,
      place: null,
      chantierId: null,
    });
  }
  return items.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}

/** Plage horaire d'une journée (HH:MM), dans l'éditeur d'horaires. */
export type DayRange = { start: string; end: string };
/** Horaires de la semaine, jour par jour. */
export type WeekHours = Record<Weekday, DayRange[]>;

/** Journée ouverte d'un geste : 8 h – 12 h et 13 h 30 – 17 h 30. */
export const DEFAULT_DAY_RANGES: readonly DayRange[] = [
  { start: "08:00", end: "12:00" },
  { start: "13:30", end: "17:30" },
];

const workdays = (ranges: readonly DayRange[], saturdayMorning = false): HoursRange[] =>
  ([1, 2, 3, 4, 5] as const)
    .flatMap((weekday) => ranges.map((r): HoursRange => ({ weekday, ...r })))
    .concat(saturdayMorning ? [{ weekday: 6, start: "08:00", end: "12:00" }] : []);

export type HoursPreset = "semaine" | "samedi" | "continue" | "vide";

/** Modèles d'horaires courants dans le bâtiment, dans l'ordre d'affichage. */
export const HOURS_PRESETS: Readonly<Record<HoursPreset, readonly HoursRange[]>> = {
  semaine: SUGGESTED_HOURS,
  samedi: workdays(DEFAULT_DAY_RANGES, true),
  continue: workdays([{ start: "07:30", end: "16:00" }]),
  vide: [],
};

/** Horaires rangés par jour de la semaine, plages dans l'ordre de la journée. */
export function weekHours(hours: readonly HoursRange[]): WeekHours {
  return Object.fromEntries(
    WEEKDAYS.map((d) => [
      d,
      hours
        .filter((h) => h.weekday === d)
        .sort((a, b) => a.start.localeCompare(b.start))
        .map(({ start, end }) => ({ start, end })),
    ]),
  ) as WeekHours;
}

/** Horaires de la semaine remis à plat (contrôles, enregistrement). */
export function hoursOfWeek(week: WeekHours): HoursRange[] {
  return WEEKDAYS.flatMap((weekday) => week[weekday].map((r) => ({ weekday, ...r })));
}

/** Nouvelle plage après la dernière de la journée : une heure plus tard, pour deux heures. */
export function nextDayRange(ranges: readonly DayRange[]): DayRange {
  const last = ranges[ranges.length - 1];
  const startMinutes = last ? Math.min(timeToMinutes(last.end) + 60, 21 * 60) : 8 * 60;
  return {
    start: minutesToTime(startMinutes),
    end: minutesToTime(Math.min(startMinutes + 120, 23 * 60 + 45)),
  };
}

/** Horaires du lundi recopiés du mardi au vendredi. */
export function copyMondayToWeekdays(week: WeekHours): WeekHours {
  return {
    ...week,
    ...Object.fromEntries(([2, 3, 4, 5] as const).map((d) => [d, week[1].map((r) => ({ ...r }))])),
  };
}

/** Durée de travail de la semaine, en minutes. */
export function weeklyMinutes(hours: readonly HoursRange[]): number {
  return hours.reduce((sum, h) => sum + timeToMinutes(h.end) - timeToMinutes(h.start), 0);
}

/** Jours qui se suivent avec les mêmes horaires : « lundi à vendredi » d'un seul coup d'œil (F-454). */
export type HoursGroup = { from: Weekday; to: Weekday; ranges: DayRange[] };

export function hoursGroups(week: WeekHours): HoursGroup[] {
  const groups: HoursGroup[] = [];
  for (const weekday of WEEKDAYS) {
    const ranges = week[weekday];
    if (ranges.length === 0) continue;
    const last = groups[groups.length - 1];
    if (
      last &&
      last.to === weekday - 1 &&
      last.ranges.length === ranges.length &&
      last.ranges.every((r, i) => r.start === ranges[i]?.start && r.end === ranges[i]?.end)
    ) {
      last.to = weekday;
    } else {
      groups.push({ from: weekday, to: weekday, ranges });
    }
  }
  return groups;
}

/** Part de la journée dessinée (en minutes) : une heure de marge autour des horaires. */
export function hoursSpan(hours: readonly HoursRange[]): { start: number; end: number } {
  if (hours.length === 0) return { start: 7 * 60, end: 19 * 60 };
  const first = Math.min(...hours.map((h) => timeToMinutes(h.start)));
  const last = Math.max(...hours.map((h) => timeToMinutes(h.end)));
  return {
    start: Math.max(0, Math.floor(first / 60) * 60 - 60),
    end: Math.min(24 * 60, Math.ceil(last / 60) * 60 + 60),
  };
}
