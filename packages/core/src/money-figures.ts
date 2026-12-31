import { SIGN_RATE_DAYS } from "./artisan-activity";

/**
 * Chiffres clés des onglets de la rubrique « Argent » (refonte « Nette », ADR 0247) : un bandeau
 * en tête de chaque liste. Calculs purs, montants en centimes ; mois et année au format de Paris
 * passés par l'appelant (`today` : AAAA-MM-JJ).
 */

/** Devis : à envoyer, en attente de signature (nombre et montant), taux de signature sur 6 mois. */
export function quoteFigures(
  quotes: readonly { status: string; totalTtcCents: number; sentAt: string | null }[],
  now: Date = new Date(),
): { toSendCount: number; pendingCount: number; pendingCents: number; signRate: number | null } {
  const since = now.getTime() - SIGN_RATE_DAYS * 86_400_000;
  // Comme le tableau de bord : les devis envoyés des 6 derniers mois, remplacés exclus.
  const recent = quotes.filter(
    (q) =>
      q.status !== "brouillon" &&
      q.status !== "remplace" &&
      q.sentAt !== null &&
      Date.parse(q.sentAt) >= since,
  );
  const pending = quotes.filter((q) => q.status === "envoye");
  return {
    toSendCount: quotes.filter((q) => q.status === "brouillon").length,
    pendingCount: pending.length,
    pendingCents: pending.reduce((sum, q) => sum + q.totalTtcCents, 0),
    signRate: recent.length
      ? Math.round((100 * recent.filter((q) => q.status === "signe").length) / recent.length)
      : null,
  };
}

/** Factures : facturé ce mois (montant, nombre) et depuis le début de l'année. */
export function invoiceFigures(
  invoices: readonly { issuedOn: string; totalTtcCents: number }[],
  today: string,
): { monthCents: number; monthCount: number; yearCents: number } {
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const inMonth = invoices.filter((i) => i.issuedOn.slice(0, 7) === month);
  return {
    monthCents: inMonth.reduce((sum, i) => sum + i.totalTtcCents, 0),
    // Un avoir (montant négatif, lot 111 C2a) réduit le total sans compter comme une facture.
    monthCount: inMonth.filter((i) => i.totalTtcCents >= 0).length,
    yearCents: invoices
      .filter((i) => i.issuedOn.slice(0, 4) === year)
      .reduce((sum, i) => sum + i.totalTtcCents, 0),
  };
}

/** Dépenses du mois : total TTC, TVA payée (récupérable si l'artisan y est assujetti), nombre. */
export function expenseMonthFigures(
  expenses: readonly { issuedOn: string; totalTtcCents: number; totalTvaCents: number }[],
  today: string,
): { monthCents: number; monthTvaCents: number; monthCount: number } {
  const month = today.slice(0, 7);
  const inMonth = expenses.filter((e) => e.issuedOn.slice(0, 7) === month);
  return {
    monthCents: inMonth.reduce((sum, e) => sum + e.totalTtcCents, 0),
    monthTvaCents: inMonth.reduce((sum, e) => sum + e.totalTvaCents, 0),
    monthCount: inMonth.length,
  };
}

/** Lignes d'une liste rangées par mois (AAAA-MM), le plus récent d'abord, avec leur total (F-454). */
export type MonthGroup<T> = { month: string; rows: T[]; cents: number };

export function monthGroups<T>(
  rows: readonly T[],
  dateOf: (row: T) => string,
  centsOf: (row: T) => number,
): MonthGroup<T>[] {
  const groups = new Map<string, MonthGroup<T>>();
  for (const row of rows) {
    const month = dateOf(row).slice(0, 7);
    const group = groups.get(month) ?? { month, rows: [], cents: 0 };
    group.rows.push(row);
    group.cents += centsOf(row);
    groups.set(month, group);
  }
  return [...groups.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** Facture vue par le suivi des règlements (F-491). */
export type InvoiceDueRow = {
  id: string;
  kind: string;
  totalTtcCents: number;
  paidOn?: string | null;
  dueOn?: string | null;
  retentionCents?: number | null;
  /** Avoir : facture qu'il annule, en tout ou partie. */
  creditedInvoiceId?: string | null;
};

/** Reste à payer d'une facture, avoirs et retenue déduits ; jours de retard (0 dans les temps). */
export type InvoiceDue = { cents: number; lateDays: number };

/**
 * Factures à encaisser (F-491) : libres et situations pas encore réglées. Les autres sont émises au
 * paiement. `credited` : avoirs émis sur chaque facture (TTC).
 */
export function invoiceDues(
  invoices: readonly InvoiceDueRow[],
  today: string,
): {
  credited: ReadonlyMap<string, number>;
  dues: ReadonlyMap<string, InvoiceDue>;
  totalCents: number;
  lateCents: number;
} {
  const credited = new Map<string, number>();
  for (const i of invoices) {
    if (i.kind !== "avoir" || !i.creditedInvoiceId) continue;
    credited.set(i.creditedInvoiceId, (credited.get(i.creditedInvoiceId) ?? 0) + i.totalTtcCents);
  }
  const dues = new Map<string, InvoiceDue>();
  let totalCents = 0;
  let lateCents = 0;
  for (const i of invoices) {
    if ((i.kind !== "libre" && i.kind !== "situation") || i.paidOn) continue;
    const cents = i.totalTtcCents - (credited.get(i.id) ?? 0) - (i.retentionCents ?? 0);
    if (cents <= 0) continue;
    const late = i.dueOn ? (Date.parse(today) - Date.parse(i.dueOn)) / 86_400_000 : 0;
    const lateDays = Math.max(0, Math.round(late));
    dues.set(i.id, { cents, lateDays });
    totalCents += cents;
    if (lateDays > 0) lateCents += cents;
  }
  return { credited, dues, totalCents, lateCents };
}
