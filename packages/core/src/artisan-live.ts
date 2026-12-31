/**
 * Espace artisan « vivant » (lot 101, F-245, ADR 0443) : étapes du chantier vues par l'artisan,
 * délai de réponse d'une demande, mois en cours face au mois précédent, barres des encaissements,
 * marge du mois et journée de l'artisan. Règles pures, partagées par l'appli (et le site plus tard).
 */
import { parisDateTime, type AgendaItem } from "./agenda";
import type { ChantierStatus } from "./chantier-state";

/**
 * Étapes du chantier côté artisan, chacune avec sa couleur dans l'interface : la visite, le devis,
 * le devis signé (acompte et date de démarrage), les travaux, la réception (jusqu'au solde), puis
 * le chantier clôturé. Le particulier garde son propre stepper (CHANTIER_STEPS).
 */
export const ARTISAN_STAGES = ["visite", "devis", "signe", "travaux", "reception", "clos"] as const;
export type ArtisanStage = (typeof ARTISAN_STAGES)[number];

/** Étape en cours, index dans ARTISAN_STAGES ; null pour un chantier annulé, refusé ou en litige. */
export function artisanStageIndex(status: ChantierStatus): number | null {
  switch (status) {
    case "demande_envoyee":
    case "rdv_planifie":
      return 0;
    case "devis_envoye":
    case "devis_en_revision":
      return 1;
    case "devis_signe":
    case "acompte_paye":
    case "planifie":
      return 2;
    case "en_cours":
      return 3;
    case "travaux_termines":
    case "reserves_a_lever":
    case "receptionne":
      return 4;
    case "cloture":
      return 5;
    default:
      return null;
  }
}

export function artisanStage(status: ChantierStatus): ArtisanStage | null {
  const index = artisanStageIndex(status);
  return index === null ? null : (ARTISAN_STAGES[index] ?? null);
}

/**
 * Délai de réponse d'une demande, pour l'anneau qui se vide : part du délai qui reste (0 à 1) et
 * heures pleines restantes, comme les chiffres de la liste (au moins 1 tant qu'elle court, 0 une fois
 * expirée). Délai inconnu (dates invalides ou
 * inversées) : anneau plein.
 */
export function responseWindow(
  createdAt: string,
  expiresAt: string,
  now: Date,
): { left: number; hours: number } {
  const start = Date.parse(createdAt);
  const end = Date.parse(expiresAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return { left: 1, hours: 0 };
  }
  const remaining = Math.max(0, end - now.getTime());
  return {
    left: Math.min(1, remaining / (end - start)),
    hours: remaining > 0 ? Math.max(1, Math.floor(remaining / 3_600_000)) : 0,
  };
}

/** Moins de 24 h pour répondre : l'anneau passe au rouge. */
export const RESPONSE_URGENT_HOURS = 24;

/**
 * Mois en cours face au mois précédent ENTIER (et non à la même date, qui donnait « −100 % » en
 * début de mois) : part déjà atteinte, ou mois précédent dépassé. Rien sans encaissement le mois
 * précédent.
 */
export type MonthAgainstPrevious = { kind: "depasse" | "en_cours"; percent: number } | null;

export function monthAgainstPrevious(
  currentCents: number,
  previousMonthCents: number,
): MonthAgainstPrevious {
  if (previousMonthCents <= 0) return null;
  const percent = Math.round((currentCents / previousMonthCents) * 100);
  return { kind: currentCents >= previousMonthCents ? "depasse" : "en_cours", percent };
}

/** Mois de Paris (« 2026-12 ») d'un instant. */
export function parisMonth(at: Date): string {
  return parisDateTime(at).date.slice(0, 7);
}

/** Mois `offset` mois avant `month` (« 2026-12 », 1 → « 2026-11 »). */
export function monthBefore(month: string, offset: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) - offset;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/**
 * Encaissements des `count` derniers mois (le mois en cours compris, le plus ancien d'abord), pour
 * les barres de l'accueil et d'Argent. Les mois du début sans aucun encaissement sont retirés (un
 * artisan arrivé en mai ne voit pas six barres vides), le mois en cours reste toujours.
 */
export function revenueBars(
  payments: readonly { amountCents: number; paidAt: string | null }[],
  now: Date,
  count = 8,
): { month: string; cents: number; current: boolean }[] {
  const current = parisMonth(now);
  const months = Array.from({ length: count }, (_, i) => monthBefore(current, count - 1 - i));
  const totals = new Map(months.map((m) => [m, 0]));
  for (const p of payments) {
    if (!p.paidAt) continue;
    const month = parisMonth(new Date(p.paidAt));
    const total = totals.get(month);
    if (total !== undefined) totals.set(month, total + p.amountCents);
  }
  const bars = months.map((month) => ({
    month,
    cents: totals.get(month) ?? 0,
    current: month === current,
  }));
  const first = bars.findIndex((b) => b.cents > 0 || b.current);
  return bars.slice(first);
}

/** Encaissé du mois précédent ENTIER (heure de Paris), pour monthAgainstPrevious. */
export function previousMonthCents(
  payments: readonly { amountCents: number; paidAt: string | null }[],
  now: Date,
): number {
  const previous = monthBefore(parisMonth(now), 1);
  return payments
    .filter((p) => p.paidAt && parisMonth(new Date(p.paidAt)) === previous)
    .reduce((sum, p) => sum + p.amountCents, 0);
}

/**
 * Marge du mois en cours : montants hors taxes des factures émises ce mois-ci moins les dépenses
 * hors taxes du mois (date de la pièce). Avoirs en négatif (`marginInvoices`). Une estimation pour
 * l'artisan, pas une comptabilité.
 */
export function monthMarginCents(
  input: {
    invoices: readonly { issuedOn: string; htCents: number }[];
    expenses: readonly { issuedOn: string; htCents: number }[];
  },
  now: Date,
): { incomeCents: number; expensesCents: number; marginCents: number } {
  const month = parisMonth(now);
  const sum = (rows: readonly { issuedOn: string; htCents: number }[]) =>
    rows.filter((r) => r.issuedOn.slice(0, 7) === month).reduce((s, r) => s + r.htCents, 0);
  const incomeCents = sum(input.invoices);
  const expensesCents = sum(input.expenses);
  return { incomeCents, expensesCents, marginCents: incomeCents - expensesCents };
}

/**
 * Journée de l'artisan (accueil « ma journée ») : les éléments de l'agenda du jour, dans l'ordre,
 * sans les plages lues dans le calendrier du téléphone ; le chantier du jour et l'élément en cours
 * ou le prochain. Les dates sont celles de Paris. Quand plusieurs éléments se chevauchent (un jour
 * de travaux 8 h-17 h et un démarrage à 15 h 55), le dernier commencé est celui « en cours » (F-263) ;
 * le chantier du jour est celui en cours, sinon le prochain, sinon le premier de la journée.
 * `running` : l'élément vraiment en cours à cet instant (pastille « Maintenant »), jamais le
 * prochain (F-268 : « Maintenant » sur un rendez-vous de 13 h 30 à 10 h 47).
 */
export function artisanDay<T extends AgendaItem>(
  items: readonly T[],
  now: Date,
): { items: T[]; focus: T | null; current: T | null; running: T | null } {
  const today = parisDateTime(now).date;
  const day = items
    .filter((i) => i.kind !== "occupe" && parisDateTime(new Date(i.start)).date === today)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const t = now.getTime();
  const running = (i: T) => {
    const start = Date.parse(i.start);
    return start <= t && t < start + i.durationMinutes * 60_000;
  };
  const upcoming = (i: T) => Date.parse(i.start) > t;
  const site = (i: T) => (i.kind === "chantier" || i.kind === "demarrage") && i.chantierId !== null;
  const lastRunning = (pick: (i: T) => boolean) =>
    [...day].reverse().find((i) => running(i) && pick(i));
  const inProgress = lastRunning(() => true) ?? null;
  const current = inProgress ?? day.find(upcoming) ?? null;
  const focus =
    lastRunning(site) ??
    day.find((i) => site(i) && upcoming(i)) ??
    day.find((i) => i.kind === "chantier" && i.chantierId) ??
    day.find(site) ??
    null;
  return { items: day, focus, current, running: inProgress };
}
