/**
 * Vue « Chantiers » de l'agenda (F-450, ADR 0612) : chantiers signés rangés en quatre groupes (en
 * cours, à venir, à planifier, terminés) et leur place sur la frise. Dates AAAA-MM-JJ à Paris.
 */
import { addDays, daysBetween, mondayOf, parisDateTime } from "./agenda";
import type { ChantierStatus } from "./chantier-state";

export const WORKS_GROUPS = ["en_cours", "a_venir", "a_planifier", "termines"] as const;
export type WorksGroup = (typeof WORKS_GROUPS)[number];

/** Chantier tel que la base le donne (artisan_chantiers). */
export type WorksSource = {
  chantier_id: string;
  status: ChantierStatus;
  title: string;
  ville_nom: string | null;
  client_first_name: string | null;
  client_last_name: string | null;
  start_at: string | null;
  works_end_at?: string | null;
  /** Premier jour de travaux posé : lu à part, la base ne donne ici que le dernier. */
  works_start_at?: string | null;
};

export type WorksRow = {
  chantierId: string;
  title: string;
  client: string | null;
  town: string | null;
  /** Premier et dernier jour de travaux ; null quand rien n'est posé (fin inconnue : `last`). */
  first: string | null;
  last: string | null;
  /** À venir : jours avant le premier jour. En cours : jours avant le dernier (négatif : dépassé). */
  left: number | null;
};

const DONE: readonly ChantierStatus[] = ["travaux_termines", "receptionne", "cloture"];
const SIGNED: readonly ChantierStatus[] = ["devis_signe", "acompte_paye", "planifie"];
const RUNNING: readonly ChantierStatus[] = ["en_cours", "reserves_a_lever"];

const dayOf = (iso: string | null | undefined): string | null =>
  iso && Number.isFinite(Date.parse(iso)) ? parisDateTime(new Date(iso)).date : null;

/** Groupe d'un chantier ; null avant la signature, ou s'il est annulé, refusé ou en litige. */
function groupOf(status: ChantierStatus, first: string | null, today: string): WorksGroup | null {
  if (DONE.includes(status)) return "termines";
  if (RUNNING.includes(status)) return "en_cours";
  if (!SIGNED.includes(status)) return null;
  if (!first) return "a_planifier";
  return first <= today ? "en_cours" : "a_venir";
}

/** Fins de travaux plus anciennes : hors de la frise, leur premier jour ne sert plus. */
const STARTS_BACK_DAYS = 120;

/** Chantiers aux jours de travaux posés, dont le premier jour est à lire. */
export function worksToDate(sources: readonly WorksSource[], today: string): string[] {
  const since = addDays(today, -STARTS_BACK_DAYS);
  return sources
    .filter((s) => (dayOf(s.works_end_at) ?? "") >= since)
    .map((s) => s.chantier_id)
    .sort();
}

/** Premier jour de travaux de chaque chantier, d'après ses jours posés. */
export function worksStarts(
  slots: readonly { chantier_id: string; starts_at: string }[],
): Record<string, string> {
  const starts: Record<string, string> = {};
  for (const { chantier_id: id, starts_at: at } of slots) {
    const known = starts[id];
    if (!known || Date.parse(at) < Date.parse(known)) starts[id] = at;
  }
  return starts;
}

const earliest = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : (a ?? b));

export function worksGroups(
  sources: readonly WorksSource[],
  today: string,
): Record<WorksGroup, WorksRow[]> {
  const groups: Record<WorksGroup, WorksRow[]> = {
    en_cours: [],
    a_venir: [],
    a_planifier: [],
    termines: [],
  };
  for (const s of sources) {
    // Le démarrage convenu ou le premier jour posé, selon ce qui vient d'abord.
    const start = earliest(dayOf(s.start_at), dayOf(s.works_start_at));
    const end = dayOf(s.works_end_at);
    const first = start ?? end;
    const group = groupOf(s.status, first, today);
    // Sans jours de travaux posés, la fin d'un chantier en cours n'est pas connue.
    const known = end && first && end < first ? first : end;
    const last = known ?? (group === "en_cours" ? null : first);
    if (!group) continue;
    groups[group].push({
      chantierId: s.chantier_id,
      title: s.title,
      client: [s.client_first_name, s.client_last_name].filter(Boolean).join(" ") || null,
      town: s.ville_nom,
      first,
      last,
      left:
        group === "a_venir" && first
          ? daysBetween(today, first)
          : group === "en_cours" && last
            ? daysBetween(today, last)
            : null,
    });
  }
  // Une date inconnue passe après les autres.
  const by = (key: "first" | "last", way: 1 | -1) => (a: WorksRow, b: WorksRow) =>
    a[key] === b[key] ? 0 : !a[key] ? 1 : !b[key] ? -1 : a[key] < b[key] ? -way : way;
  groups.en_cours.sort(by("last", 1));
  groups.a_venir.sort(by("first", 1));
  groups.termines.sort(by("last", -1));
  return groups;
}

/** Frise : seize semaines, dont cinq avant la date choisie. */
export const WORKS_WEEKS = 16;
export const WORKS_WEEKS_BEFORE = 5;
/** Pas des flèches « précédent » et « suivant ». */
export const WORKS_STEP_DAYS = 28;

export type WorksWindow = {
  from: string;
  to: string;
  days: number;
  /** Mois affichés (AAAA-MM), avec leur position et leur largeur en part de la frise (0 à 1). */
  months: { month: string; at: number; size: number }[];
};

export function worksWindow(date: string): WorksWindow {
  const from = addDays(mondayOf(date), -7 * WORKS_WEEKS_BEFORE);
  const days = 7 * WORKS_WEEKS;
  const months: WorksWindow["months"] = [];
  for (let i = 0; i < days; i += 1) {
    const month = addDays(from, i).slice(0, 7);
    const current = months.at(-1);
    if (current?.month === month) current.size += 1 / days;
    else months.push({ month, at: i / days, size: 1 / days });
  }
  return { from, to: addDays(from, days - 1), days, months };
}

export type WorksBar =
  | { side: "in"; at: number; size: number; cutLeft: boolean; cutRight: boolean }
  | { side: "before" | "after" };

/**
 * Place d'un chantier sur la frise ; null sans date. Un chantier en cours va au moins jusqu'à
 * aujourd'hui.
 */
export function worksBar(
  row: Pick<WorksRow, "first" | "last">,
  window: WorksWindow,
  runningOn: string | null = null,
): WorksBar | null {
  const planned = row.last ?? runningOn;
  if (!row.first || !planned) return null;
  const last = runningOn && planned < runningOn ? runningOn : planned;
  if (last < window.from) return { side: "before" };
  if (row.first > window.to) return { side: "after" };
  const cutLeft = row.first < window.from;
  const cutRight = last > window.to;
  const start = cutLeft ? 0 : daysBetween(window.from, row.first);
  const end = cutRight ? window.days : daysBetween(window.from, last) + 1;
  return {
    side: "in",
    at: start / window.days,
    size: (end - start) / window.days,
    cutLeft,
    cutRight,
  };
}
