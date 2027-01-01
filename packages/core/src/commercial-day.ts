import { parisLocalToDate } from "./appointment";
import { addDays, minutesToTime, weekdayOf } from "./agenda";
import { COMMERCIAL_SECTORS } from "./commercial-sectors";
import { FLEET_TARGET } from "./fleet-target";

/**
 * Journée du conseiller (F-514, ADR 0673) : « À faire » (retard, aujourd'hui, à venir), semaine et
 * créneaux du planning, taux de réussite, couverture du secteur et ordre de l'équipe. Règles pures,
 * partagées par les écrans du conseiller et du responsable.
 */

// ---------------------------------------------------------------------------------------------
// À faire
// ---------------------------------------------------------------------------------------------

export const TODO_STATES = ["retard", "jour", "avenir"] as const;
export type TodoState = (typeof TODO_STATES)[number];

/** Rouge : la date est passée. Orange : c'est pour aujourd'hui. Vert : rien ne presse. */
export function todoState(dueOn: string, today: string): TodoState {
  return dueOn < today ? "retard" : dueOn === today ? "jour" : "avenir";
}

/** Le plus en retard d'abord, puis aujourd'hui, puis à venir ; à date égale, à l'heure. */
export function sortTodo<T extends { due_on: string; at: string | null; subject: string }>(
  rows: readonly T[],
): T[] {
  return [...rows].sort(
    (a, b) =>
      a.due_on.localeCompare(b.due_on) ||
      (a.at ?? "9").localeCompare(b.at ?? "9") ||
      a.subject.localeCompare(b.subject),
  );
}

export function todoCounts(
  rows: readonly { due_on: string }[],
  today: string,
): Record<TodoState | "tout", number> {
  const counts = { tout: rows.length, retard: 0, jour: 0, avenir: 0 };
  for (const row of rows) counts[todoState(row.due_on, today)] += 1;
  return counts;
}

// ---------------------------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------------------------

/** Journée affichée, de 8 h à 19 h ; un rendez-vous plus tôt ou plus tard agrandit la grille. */
export const PLANNING_START = 8 * 60;
export const PLANNING_END = 19 * 60;
/** Un rendez-vous se pose au quart d'heure. */
export const PLANNING_STEP = 15;
/** Durée d'une visite ou d'un appel quand rien n'est précisé. */
export const PLANNING_DEFAULT_MINUTES = 45;

/** Jour et minute à Paris d'un instant : « 2027-01-04 », 615 pour 10 h 15. */
export function parisDayMinutes(iso: string): { day: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("fr-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "0";
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/** Instant d'un jour et d'une minute, à l'heure de Paris. */
export const slotToIso = (day: string, minutes: number) =>
  parisLocalToDate(day, minutesToTime(minutes)).toISOString();

/** Le quart d'heure le plus proche, dans la journée affichée. */
export function snapMinutes(
  minutes: number,
  length = PLANNING_DEFAULT_MINUTES,
  start = PLANNING_START,
  end = PLANNING_END,
): number {
  const snapped = Math.round(minutes / PLANNING_STEP) * PLANNING_STEP;
  return Math.min(Math.max(snapped, start), Math.max(start, end - Math.min(length, 60)));
}

export type DayEntry = { id: string; starts_at: string; minutes: number; status?: string };

/** Le rendez-vous qui occupe déjà ce moment, sinon null. Un rendez-vous fini ne gêne plus. */
export function slotConflict<T extends DayEntry>(
  entries: readonly T[],
  startsAt: string,
  minutes: number,
  except?: string,
): T | null {
  const from = Date.parse(startsAt);
  const to = from + minutes * 60_000;
  return (
    entries.find((e) => {
      if (e.id === except || e.status === "fait" || e.status === "annule") return false;
      const start = Date.parse(e.starts_at);
      return start < to && start + e.minutes * 60_000 > from;
    }) ?? null
  );
}

/** Créneaux proposés dans une journée : toutes les 30 minutes, libre ou pris, jamais passés. */
export function daySlots(
  entries: readonly DayEntry[],
  day: string,
  minutes: number,
  now: Date,
  except?: string,
  step = 30,
): { time: string; minutes: number; free: boolean }[] {
  const out: { time: string; minutes: number; free: boolean }[] = [];
  for (let m = PLANNING_START; m < PLANNING_END; m += step) {
    const iso = slotToIso(day, m);
    if (Date.parse(iso) < now.getTime()) continue;
    out.push({
      time: minutesToTime(m),
      minutes: m,
      free: slotConflict(entries, iso, minutes, except) === null,
    });
  }
  return out;
}

/** Colonnes côte à côte quand des rendez-vous se chevauchent : `col` sur `cols`. */
export function layoutDay<T extends DayEntry>(
  entries: readonly T[],
): { entry: T; col: number; cols: number }[] {
  const rows = [...entries].sort(
    (a, b) => a.starts_at.localeCompare(b.starts_at) || b.minutes - a.minutes,
  );
  const out: { entry: T; col: number; cols: number }[] = [];
  let group: { entry: T; col: number; cols: number }[] = [];
  let groupEnd = 0;
  const close = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    for (const g of group) g.cols = cols;
    out.push(...group);
    group = [];
  };
  for (const entry of rows) {
    const start = Date.parse(entry.starts_at);
    const end = start + entry.minutes * 60_000;
    if (group.length > 0 && start >= groupEnd) close();
    const busy = new Set(
      group
        .filter((g) => Date.parse(g.entry.starts_at) + g.entry.minutes * 60_000 > start)
        .map((g) => g.col),
    );
    let col = 0;
    while (busy.has(col)) col += 1;
    group.push({ entry, col, cols: 1 });
    groupEnd = group.length === 1 ? end : Math.max(groupEnd, end);
  }
  close();
  return out;
}

/** Jour proposé pour un nouveau rendez-vous : aujourd'hui avant 17 h en semaine, sinon le jour ouvré suivant. */
export function suggestedDay(today: string, minutesNow: number): string {
  let day = minutesNow < 17 * 60 ? today : addDays(today, 1);
  while (weekdayOf(day) > 5) day = addDays(day, 1);
  return day;
}

// ---------------------------------------------------------------------------------------------
// Taux de réussite
// ---------------------------------------------------------------------------------------------

/** Cumul à une date : rencontrés, inscrits, validés, abonnés, essais arrivés au bout. */
export type Scorecard = {
  met: number;
  signups: number;
  validated: number;
  subscribed: number;
  trials_done: number;
};

export type ScoreStep = {
  key: "met" | "signups" | "validated" | "subscribed";
  value: number;
  /** Part de l'étape d'avant, en pourcentage entier ; null sans base, et pour la première étape. */
  rate: number | null;
  /** Écart en points avec le taux du mois d'avant ; null si l'un des deux n'existe pas. */
  delta: number | null;
};

/** En dessous, un taux bouge trop d'un artisan à l'autre pour être comparé. */
export const SCORE_MIN_BASE = 5;

const rate = (part: number, base: number) =>
  base > 0 ? Math.min(100, Math.round((part / base) * 100)) : null;

/**
 * L'entonnoir et ses taux. Le dernier taux ne compte que les essais terminés : un artisan encore
 * en essai n'a pas dit non.
 */
export function scoreSteps(now: Scorecard, before: Scorecard): ScoreStep[] {
  const step = (
    key: ScoreStep["key"],
    base: "met" | "signups" | "trials_done" | null,
  ): ScoreStep => {
    if (!base) return { key, value: now[key], rate: null, delta: null };
    const current = rate(now[key], now[base]);
    const previous = before[base] >= SCORE_MIN_BASE ? rate(before[key], before[base]) : null;
    return {
      key,
      value: now[key],
      rate: current,
      delta: current !== null && previous !== null ? current - previous : null,
    };
  };
  return [
    step("met", null),
    step("signups", "met"),
    step("validated", "signups"),
    step("subscribed", "trials_done"),
  ];
}

/** Ce que le taux le plus faible suggère de travailler ; null tant que les chiffres sont trop petits. */
export function scoreAdvice(now: Scorecard): "rencontres" | "dossiers" | "essais" | null {
  const options = [
    { key: "rencontres" as const, base: now.met, value: rate(now.signups, now.met), goal: 35 },
    {
      key: "dossiers" as const,
      base: now.signups,
      value: rate(now.validated, now.signups),
      goal: 80,
    },
    {
      key: "essais" as const,
      base: now.trials_done,
      value: rate(now.subscribed, now.trials_done),
      goal: 60,
    },
  ].filter((o) => o.base >= SCORE_MIN_BASE && o.value !== null);
  const worst = options.sort(
    (a, b) => (a.value as number) / a.goal - (b.value as number) / b.goal,
  )[0];
  return worst && (worst.value as number) < worst.goal ? worst.key : null;
}

// ---------------------------------------------------------------------------------------------
// Couverture du secteur
// ---------------------------------------------------------------------------------------------

export type CoverageRow = { trade: string; postal_code: string; artisans: number };
export type TradeCoverage = { trade: string; done: number; target: number; missing: number };

/** Un code postal est dans une zone faite de codes ou de départements (« 06 », « 06400 »). */
export const inZone = (postalCode: string, zone: readonly string[]) =>
  zone.length === 0 || zone.some((z) => postalCode.startsWith(z));

/**
 * Artisans en ligne par métier dans une zone, face à la flotte visée (ADR 0425). `share` : la part
 * de la flotte du département qui revient à cette zone.
 */
export function zoneCoverage(
  rows: readonly CoverageRow[],
  zone: readonly string[],
  targets: Readonly<Record<string, number>>,
): TradeCoverage[] {
  return Object.entries(targets)
    .map(([trade, target]) => {
      const done = rows
        .filter((r) => r.trade === trade && inZone(r.postal_code, zone))
        .reduce((sum, r) => sum + r.artisans, 0);
      return { trade, done, target, missing: Math.max(0, target - done) };
    })
    .sort(
      (a, b) =>
        a.done / a.target - b.done / b.target ||
        b.missing - a.missing ||
        a.trade.localeCompare(b.trade),
    );
}

/** Flotte visée par métier, pour tout ou partie des cinq secteurs de la flotte. */
export function fleetTargets(sectors: readonly number[] = [1, 2, 3, 4, 5]): Record<string, number> {
  return Object.fromEntries(
    Object.entries(FLEET_TARGET).map(([trade, bySector]) => [
      trade,
      sectors.reduce((sum, s) => sum + (bySector[s] ?? 0), 0),
    ]),
  );
}

/**
 * Flotte visée dans la zone d'un conseiller : la part de chaque secteur que couvrent ses codes
 * postaux, au moins un artisan par métier. Sans zone : tout le département.
 */
export function zoneTargets(zone: readonly string[]): Record<string, number> {
  if (zone.length === 0) return fleetTargets();
  const shares = COMMERCIAL_SECTORS.map((sector) => ({
    number: sector.number,
    share:
      sector.postalCodes.filter((code) => inZone(code, zone)).length / sector.postalCodes.length,
  }));
  if (!shares.some((s) => s.share > 0)) return {};
  return Object.fromEntries(
    Object.entries(FLEET_TARGET).map(([trade, bySector]) => [
      trade,
      Math.max(
        1,
        Math.round(shares.reduce((sum, s) => sum + (bySector[s.number] ?? 0) * s.share, 0)),
      ),
    ]),
  );
}

/** Une case de la couverture : un métier dans un secteur de la flotte. */
export type CoverageCell = TradeCoverage & { sector: number; level: 0 | 1 | 2 | 3 };

/** Couverture par métier et par secteur, avec son niveau : rien, un peu, à moitié, bien. */
export function coverageCells(rows: readonly CoverageRow[]): CoverageCell[] {
  return COMMERCIAL_SECTORS.flatMap((sector) =>
    Object.entries(FLEET_TARGET).map(([trade, bySector]) => {
      const target = bySector[sector.number] ?? 0;
      const done = rows
        .filter((r) => r.trade === trade && sector.postalCodes.includes(r.postal_code))
        .reduce((sum, r) => sum + r.artisans, 0);
      const part = target > 0 ? done / target : 1;
      return {
        sector: sector.number,
        trade,
        done,
        target,
        missing: Math.max(0, target - done),
        level: done === 0 ? 0 : part < 1 / 3 ? 1 : part < 2 / 3 ? 2 : 3,
      } as CoverageCell;
    }),
  );
}

/**
 * Où aller en premier : les cases les plus vides, les plus gros besoins d'abord, sans deux fois le
 * même métier tant que d'autres manquent.
 */
export function firstToGo(cells: readonly CoverageCell[], count = 5): CoverageCell[] {
  const sorted = cells
    .filter((c) => c.missing > 0 && c.level < 3)
    .sort((a, b) => a.done / a.target - b.done / b.target || b.missing - a.missing);
  const seen = new Set<string>();
  const first = sorted.filter((c) => !seen.has(c.trade) && seen.add(c.trade));
  return [...first, ...sorted.filter((c) => !first.includes(c))].slice(0, count);
}

/** Conseiller dont la zone couvre le mieux un secteur ; null si aucune zone ne le touche. */
export function advisorFor<T extends { zone: readonly string[] }>(
  sector: number,
  members: readonly T[],
): T | null {
  const codes = COMMERCIAL_SECTORS.find((s) => s.number === sector)?.postalCodes ?? [];
  const best = members
    .filter((m) => m.zone.length > 0)
    .map((m) => ({ m, n: codes.filter((code) => inZone(code, m.zone)).length }))
    .sort((a, b) => b.n - a.n)[0];
  return best && best.n > 0 ? best.m : null;
}

// ---------------------------------------------------------------------------------------------
// Équipe du responsable
// ---------------------------------------------------------------------------------------------

/** Les conseillers à aider d'abord : le plus de retards, puis le plus loin de leur objectif. */
export function sortTeam<
  T extends { nom: string; late: number; done: number; goal: number | null },
>(members: readonly T[]): T[] {
  const left = (m: T) => Math.max(0, (m.goal ?? 0) - m.done);
  return [...members].sort(
    (a, b) => b.late - a.late || left(b) - left(a) || a.nom.localeCompare(b.nom, "fr"),
  );
}
