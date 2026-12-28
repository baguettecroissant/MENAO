/**
 * Écran « Agenda » (F-201, simplifié par F-450) : planning et mois, navigation, barres des chantiers
 * sur plusieurs jours et glisser-déposer. Dates AAAA-MM-JJ et heures HH:MM à Paris ; aucun accès
 * réseau ici, les écrans du site et de l'application s'en servent.
 */
import {
  addDays,
  daysBetween,
  minutesToTime,
  parisDateTime,
  weekDates,
  type AgendaItem,
} from "./agenda";
import { monthWeeks, shiftMonth } from "./agenda-month";
import { WORKS_STEP_DAYS } from "./agenda-works";
import { isValidDate } from "./appointment";

/**
 * « semaine » : le planning, une semaine en colonnes ou une liste de jours (F-450). « chantiers » :
 * les chantiers passés, en cours et à venir sur une frise.
 */
export const AGENDA_VIEWS = ["semaine", "mois", "chantiers"] as const;
export type AgendaView = (typeof AGENDA_VIEWS)[number];

/**
 * Vue et date demandées (?vue=semaine|mois|chantiers&date=AAAA-MM-JJ). Les anciens liens (?semaine=…&jour=…,
 * ?vue=jour, ?vue=liste) ouvrent le planning sur le jour donné. Date absente, invalide ou à plus de
 * deux ans : aujourd'hui.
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
 * Ce que l'agenda lit pour une vue (F-201, ADR 0405) : jours affichés, période des éléments, fin
 * de lecture des absences et, en vue Mois, les `horizonDays` prochains jours (« prochain jour
 * libre »).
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
  const days = view === "mois" ? monthWeeks(date).flat() : weekDates(date);
  const first = days[0] ?? date;
  const last = days[days.length - 1] ?? date;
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

/** Date de la période précédente (-1) ou suivante (+1). */
export function shiftAgendaDate(view: AgendaView, date: string, direction: 1 | -1): string {
  if (view === "mois") return shiftMonth(date, direction);
  return addDays(date, (view === "chantiers" ? WORKS_STEP_DAYS : 7) * direction);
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

/**
 * Éléments dont le titre, le lieu ou `more` (client du chantier) contient la recherche, sans
 * accents ni majuscules. Recherche vide : aucun résultat.
 */
export function searchAgenda<T extends AgendaItem>(
  items: readonly T[],
  query: string,
  more: (item: T) => string | null | undefined = () => null,
): T[] {
  const q = fold(query.trim());
  if (!q) return [];
  return items.filter((i) =>
    fold([i.title, i.place, more(i)].filter(Boolean).join(" ")).includes(q),
  );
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
