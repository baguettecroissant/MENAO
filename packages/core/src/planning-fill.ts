/**
 * Trous du planning (F-486, ADR 0647) : les jours entièrement libres des trois prochaines semaines,
 * et ce qui peut les remplir : d'abord les chantiers signés sans date, puis les devis en attente.
 * Un chantier voisin de ce qui est déjà prévu passe devant, pour faire moins de route.
 */
import {
  absenceOn,
  type Absence,
  addDays,
  type AgendaItem,
  type HoursRange,
  parisDateTime,
  weekdayOf,
} from "./agenda";
import { dayFree } from "./agenda-planning";
import { isPublicHoliday } from "./public-holidays";
import { agentDay } from "./space-agent-values";

export const FILL_DAYS = 21;
/** En dessous, l'agenda se tient bien. */
export const FILL_MIN_FREE = 3;
const FILL_MAX = 3;
/** Sans durée au devis : un jour par tranche de 1 200 € TTC. */
const DAY_CENTS = 120_000;
const QUOTE_DAYS_MAX = 15;

export type FillCandidate = {
  chantierId: string;
  title: string;
  client: string | null;
  town: string | null;
  postalCode: string | null;
  /** Durée annoncée au devis. */
  days: number | null;
  totalCents: number;
  /** Acompte pas encore réglé : le client doit d'abord payer. */
  waitsDeposit?: boolean;
};
export type FillProposal = FillCandidate & {
  dates: string[];
  /** Commune d'un chantier prévu la veille ou le lendemain. */
  near: string | null;
};
export type PlanningFill = {
  /** Jours ouvrés entièrement libres. */
  free: string[];
  /** Jours travaillés possibles sur la période. */
  open: number;
  proposals: FillProposal[];
  /** Devis en attente qui rempliraient le reste. */
  quotes: FillCandidate[];
};

const townOf = (place: string | null | undefined) => place?.replace(/^\d{5}\s+/, "").trim() || null;
const estimate = (c: FillCandidate) =>
  Math.min(QUOTE_DAYS_MAX, Math.max(1, c.days ?? Math.ceil(c.totalCents / DAY_CENTS)));

export function planningFill(input: {
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  toPlan: readonly FillCandidate[];
  quotes: readonly FillCandidate[];
  now: Date;
  days?: number;
}): PlanningFill {
  const { items, hours, absences, now } = input;
  const today = parisDateTime(now).date;
  const free: string[] = [];
  let open = 0;
  const dates = Array.from({ length: input.days ?? FILL_DAYS }, (_, i) => addDays(today, i + 1));
  // Un créneau seulement proposé à un client n'occupe pas encore la journée.
  const held = items.filter((i) => i.kind !== "propose");
  for (const date of dates) {
    if (absenceOn(absences, date) || isPublicHoliday(date)) continue;
    const works = hours.length
      ? hours.some((h) => h.weekday === weekdayOf(date))
      : weekdayOf(date) < 6;
    if (!works) continue;
    open++;
    if (dayFree({ date, hours, absences, items: held, now })?.kind === "journee") free.push(date);
  }

  // Commune des chantiers prévus, jour par jour (« 06600 Antibes »).
  const towns = new Map<string, string>();
  for (const i of items) {
    const town = i.kind === "chantier" || i.kind === "demarrage" ? townOf(i.place) : null;
    if (town) towns.set(parisDateTime(new Date(i.start)).date, town);
  }

  // Jours libres qui se suivent, sans jour ouvré occupé entre eux.
  const left = new Set(free);
  const proposals: FillProposal[] = [];
  const closest = (dates: readonly string[]) => {
    const town = (from: string, step: 1 | -1) => {
      for (let i = 1; i <= 3; i++) {
        const found = towns.get(addDays(from, i * step));
        if (found) return found;
      }
      return null;
    };
    return [town(dates[0] ?? "", -1), town(dates.at(-1) ?? "", 1)].filter(
      (t): t is string => t !== null,
    );
  };
  // Les plus gros d'abord : ils trouvent plus difficilement leur place.
  for (const c of [...input.toPlan].sort((a, b) => b.totalCents - a.totalCents)) {
    if (proposals.length >= FILL_MAX) break;
    const need = estimate(c);
    const runs = runsOf(free, left, dates).flatMap((run) =>
      Array.from({ length: Math.max(0, run.length - need + 1) }, (_, i) => run.slice(i, i + need)),
    );
    const near = c.town ? runs.find((run) => closest(run).includes(c.town ?? "")) : undefined;
    const chosen = near ?? runs[0];
    if (!chosen) continue;
    for (const d of chosen) left.delete(d);
    proposals.push({ ...c, dates: chosen, near: near ? c.town : null });
  }
  return {
    free,
    open,
    proposals,
    quotes: [...input.quotes].sort((a, b) => b.totalCents - a.totalCents).slice(0, FILL_MAX),
  };
}

/** Suites de jours encore libres ; un week-end entre deux ne coupe pas la suite, un jour pris oui. */
function runsOf(free: readonly string[], left: ReadonlySet<string>, dates: readonly string[]) {
  const runs: string[][] = [];
  let run: string[] = [];
  const freeSet = new Set(free);
  for (const date of dates) {
    if (left.has(date)) run.push(date);
    else if (freeSet.has(date) || weekdayOf(date) < 6) {
      if (run.length) runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}

/** « mardi 5 janvier », « du mardi 5 au jeudi 7 janvier ». */
export function fillDaysSaid(dates: readonly string[]): string {
  const first = dates[0] ?? "";
  const last = dates.at(-1) ?? first;
  if (first === last) return agentDay(first);
  const start = agentDay(first);
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `du ${sameMonth ? start.replace(/ \S+$/, "") : start} au ${agentDay(last)}`;
}

/** Chantiers et devis rendus par la base. */
export function parseFillCandidates(raw: unknown): FillCandidate[] {
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const int = (v: unknown) => {
    const n = v === null || v === undefined ? NaN : Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  };
  return (Array.isArray(raw) ? raw : []).flatMap((item): FillCandidate[] => {
    const c = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const chantierId = text(c.chantier_id);
    return chantierId
      ? [
          {
            chantierId,
            title: text(c.titre) ?? "Chantier",
            client: text(c.client),
            town: text(c.ville),
            postalCode: text(c.code_postal),
            days: int(c.jours) || null,
            totalCents: int(c.total_ttc_cents) ?? 0,
            ...(c.attend_acompte === true ? { waitsDeposit: true } : {}),
          },
        ]
      : [];
  });
}
