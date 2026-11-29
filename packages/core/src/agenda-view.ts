/**
 * Écran « Agenda » (F-201) : vues jour, semaine, mois et liste, navigation, barres des chantiers
 * sur plusieurs jours, recherche, résumé du jour et glisser-déposer. Dates AAAA-MM-JJ et heures
 * HH:MM à Paris ; aucun accès réseau ici, les écrans du site et de l'application s'en servent.
 */
import {
  addDays,
  daysBetween,
  minutesToTime,
  parisDateTime,
  weekDates,
  weekdayOf,
  type AgendaItem,
} from "./agenda";
import { monthWeeks, shiftMonth } from "./agenda-month";
import { isValidDate } from "./appointment";

export const AGENDA_VIEWS = ["jour", "semaine", "mois", "liste"] as const;
export type AgendaView = (typeof AGENDA_VIEWS)[number];
/** Jours couverts par la vue « Liste ». */
export const AGENDA_LIST_DAYS = 30;
/** Pas du glisser-déposer, en minutes. */
export const AGENDA_SNAP_MINUTES = 15;

/**
 * Vue et date demandées (?vue=jour|semaine|mois|liste&date=AAAA-MM-JJ). Les anciens liens
 * (?semaine=…&jour=…) ouvrent la semaine sur le jour donné. Date absente, invalide ou à plus de deux
 * ans : aujourd'hui.
 */
export function agendaViewFrom(
  params: { vue?: unknown; date?: unknown; semaine?: unknown; jour?: unknown },
  today: string,
): { view: AgendaView; date: string } {
  const valid = (v: unknown): v is string =>
    typeof v === "string" && isValidDate(v) && Math.abs(daysBetween(today, v)) <= 2 * 366;
  const view = AGENDA_VIEWS.find((v) => v === params.vue) ?? "semaine";
  const date = [params.date, params.jour, params.semaine].find(valid) ?? today;
  return { view, date };
}

/**
 * Ce que l'agenda lit pour une vue (F-201, F-204, ADR 0405) : jours affichés, période des
 * éléments (la semaine entière en vue Jour, pour la bande des jours du téléphone), fin de lecture
 * des absences et, en vue Mois, les `horizonDays` prochains jours (« prochain jour libre »).
 */
export function agendaLoadRange(
  view: AgendaView,
  date: string,
  today: string,
  horizonDays: number,
): {
  days: string[];
  first: string;
  last: string;
  absencesTo: string;
  upcoming: { first: string; last: string } | null;
} {
  const { days } = agendaRange(view, date);
  const loaded = view === "jour" ? weekDates(date) : days;
  const first = loaded[0] ?? date;
  const last = loaded[loaded.length - 1] ?? date;
  if (view !== "mois") return { days, first, last, absencesTo: last, upcoming: null };
  const horizon = addDays(today, horizonDays);
  return {
    days,
    first,
    last,
    absencesTo: horizon > last ? horizon : last,
    upcoming: { first: today, last: addDays(horizon, -1) },
  };
}

/** Jours affichés par la vue, du premier au dernier inclus. */
export function agendaRange(view: AgendaView, date: string): { days: string[] } {
  switch (view) {
    case "jour":
      return { days: [date] };
    case "semaine":
      return { days: weekDates(date) };
    case "mois":
      return { days: monthWeeks(date).flat() };
    case "liste":
      return { days: Array.from({ length: AGENDA_LIST_DAYS }, (_, i) => addDays(date, i)) };
  }
}

/** Date de la période précédente (-1) ou suivante (+1). */
export function shiftAgendaDate(view: AgendaView, date: string, direction: 1 | -1): string {
  switch (view) {
    case "jour":
      return addDays(date, direction);
    case "semaine":
      return addDays(date, 7 * direction);
    case "mois":
      return shiftMonth(date, direction);
    case "liste":
      return addDays(date, AGENDA_LIST_DAYS * direction);
  }
}

/** Numéro de semaine ISO 8601 (la semaine 1 contient le premier jeudi de l'année). */
export function isoWeek(date: string): number {
  const thursday = addDays(date, 4 - weekdayOf(date));
  const jan1 = `${thursday.slice(0, 4)}-01-01`;
  return Math.floor(daysBetween(jan1, thursday) / 7) + 1;
}

/** Minutes arrondies au pas du glisser-déposer, dans la journée. */
export function snapMinutes(minutes: number, step = AGENDA_SNAP_MINUTES): number {
  return Math.min(24 * 60, Math.max(0, Math.round(minutes / step) * step));
}

export type ChantierSpan = {
  chantierId: string;
  title: string | null;
  place: string | null;
  /** Colonnes (0 = premier jour affiché) de début et de fin, incluses. */
  from: number;
  to: number;
  /** Nombre total de jours de travaux du chantier. */
  days: number;
};

/** Barres « journée » des chantiers : jours de travaux consécutifs d'un même chantier réunis. */
export function chantierSpans(
  items: readonly AgendaItem[],
  days: readonly string[],
): ChantierSpan[] {
  const byChantier = new Map<string, { item: AgendaItem; col: number }[]>();
  for (const item of items) {
    if (item.kind !== "chantier" || !item.chantierId) continue;
    const col = days.indexOf(parisDateTime(new Date(item.start)).date);
    if (col === -1) continue;
    const list = byChantier.get(item.chantierId) ?? [];
    list.push({ item, col });
    byChantier.set(item.chantierId, list);
  }
  const spans: ChantierSpan[] = [];
  for (const [chantierId, list] of byChantier) {
    const cols = [...new Set(list.map((l) => l.col))].sort((a, b) => a - b);
    const first = list[0]?.item;
    let start = cols[0] ?? 0;
    cols.forEach((col, i) => {
      const next = cols[i + 1];
      if (next === col + 1) return;
      spans.push({
        chantierId,
        title: first?.title ?? null,
        place: first?.place ?? null,
        from: start,
        to: col,
        days: first?.workDay?.count ?? cols.length,
      });
      if (next !== undefined) start = next;
    });
  }
  return spans.sort((a, b) => a.from - b.from || a.chantierId.localeCompare(b.chantierId));
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Éléments dont le titre ou le lieu contient la recherche (sans accents ni majuscules). */
export function searchAgenda<T extends AgendaItem>(items: readonly T[], query: string): T[] {
  const q = fold(query.trim());
  if (!q) return [...items];
  return items.filter((i) => fold([i.title, i.place].filter(Boolean).join(" ")).includes(q));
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

/** Ce qu'il faut enregistrer après un glisser-déposer ou un étirement. */
export type AgendaMove =
  | { kind: "visite"; chantierId: string; date: string; time: string; durationMinutes: number }
  | { kind: "chantier"; id: string; chantierId: string; date: string; start: string; end: string }
  | { kind: "creneau"; id: string; date: string; start: string; end: string };

/** L'élément se déplace-t-il dans la grille ? Visite, jour de travaux, créneau non répété. */
export function agendaItemMovable(item: AgendaItem): boolean {
  if (item.kind === "visite") return Boolean(item.chantierId);
  if (item.kind === "chantier") return Boolean(item.chantierId) && item.id.startsWith("chantier-");
  return item.kind === "creneau" && !item.seriesId;
}

/**
 * Nouvelle place d'un élément (jour, début en minutes, durée), ou null s'il ne se déplace pas ici
 * (démarrage, créneau proposé ou répété, plage du téléphone) ou s'il déborderait sur le lendemain.
 */
export function movedItem(
  item: AgendaItem,
  to: { date: string; startMinutes: number; durationMinutes: number },
): AgendaMove | null {
  if (!agendaItemMovable(item) || !isValidDate(to.date)) return null;
  const end = to.startMinutes + to.durationMinutes;
  if (to.startMinutes < 0 || to.durationMinutes <= 0 || end > 24 * 60) return null;
  const start = minutesToTime(to.startMinutes);
  const endTime = minutesToTime(Math.min(end, 23 * 60 + 59));
  if (item.kind === "visite" && item.chantierId) {
    return {
      kind: "visite",
      chantierId: item.chantierId,
      date: to.date,
      time: start,
      durationMinutes: to.durationMinutes,
    };
  }
  if (item.kind === "chantier" && item.chantierId) {
    return {
      kind: "chantier",
      id: item.id.slice("chantier-".length),
      chantierId: item.chantierId,
      date: to.date,
      start,
      end: endTime,
    };
  }
  return { kind: "creneau", id: item.id, date: to.date, start, end: endTime };
}
