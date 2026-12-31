/**
 * « Vue d'ensemble » de l'onglet Argent (lot 101, F-245, ADR 0443) : encaissé du mois en cours
 * face au mois précédent entier, barres des derniers mois, total depuis la première barre, marge
 * et dépenses du mois. Règles pures ; montants en centimes.
 */
import {
  monthAgainstPrevious,
  monthBefore,
  monthMarginCents,
  parisMonth,
  revenueBars,
  type MonthAgainstPrevious,
} from "./artisan-live";

export type MoneyEnsemble = {
  /** Mois en cours (« 2026-12 ») et ce qui y est encaissé. */
  month: string;
  monthCents: number;
  /** Mois précédent et sa comparaison avec le mois en cours (null sans encaissement). */
  previousMonth: string;
  against: MonthAgainstPrevious;
  bars: { month: string; cents: number; current: boolean }[];
  /** Depuis la première barre : total et nombre de paiements ; null sans aucun paiement. */
  since: { month: string; cents: number; count: number } | null;
  /** Marge du mois : factures HT − dépenses HT. */
  margin: { incomeCents: number; expensesCents: number; marginCents: number };
  /** Pièces de dépense datées du mois. */
  expensesCount: number;
};

export function moneyEnsemble(
  input: {
    /** Argent reçu (`collectedMoney`). */
    payments: readonly { amountCents: number; paidAt: string | null }[];
    /** Factures, avoirs en négatif (`marginInvoices`). */
    invoices: readonly { issuedOn: string; htCents: number }[];
    expenses: readonly { issuedOn: string; htCents: number }[];
  },
  now: Date,
  count = 8,
): MoneyEnsemble {
  const month = parisMonth(now);
  const previousMonth = monthBefore(month, 1);
  const paid = input.payments.flatMap((p) =>
    p.paidAt ? [{ cents: p.amountCents, month: parisMonth(new Date(p.paidAt)) }] : [],
  );
  const sumOf = (m: string) => paid.filter((p) => p.month === m).reduce((s, p) => s + p.cents, 0);
  const monthCents = sumOf(month);
  const bars = revenueBars(input.payments, now, count);
  const first = bars[0]?.month ?? month;
  const inWindow = paid.filter((p) => p.month >= first && p.month <= month);
  return {
    month,
    monthCents,
    previousMonth,
    against: monthAgainstPrevious(monthCents, sumOf(previousMonth)),
    bars,
    since: inWindow.length
      ? {
          month: first,
          cents: inWindow.reduce((s, p) => s + p.cents, 0),
          count: inWindow.length,
        }
      : null,
    margin: monthMarginCents(input, now),
    expensesCount: input.expenses.filter((e) => e.issuedOn.slice(0, 7) === month).length,
  };
}

/** Un mois du graphique d'Argent (F-454) : encaissé (TTC) et marge (factures HT − dépenses HT). */
export type MoneyChartMonth = {
  month: string;
  collectedCents: number;
  marginCents: number;
  current: boolean;
};

/** Douze mois : les douze derniers, ou ceux d'une année passée quand `year` est donnée. */
export function moneyMonths(
  input: {
    payments: readonly { amountCents: number; paidAt: string | null }[];
    invoices: readonly { issuedOn: string; htCents: number }[];
    expenses: readonly { issuedOn: string; htCents: number }[];
  },
  now: Date,
  year: number | null = null,
): MoneyChartMonth[] {
  const current = parisMonth(now);
  const last = year === null ? current : `${year}-12`;
  const months = Array.from({ length: 12 }, (_, i) => monthBefore(last, 11 - i));
  const collected = new Map<string, number>();
  const margin = new Map<string, number>();
  const add = (to: Map<string, number>, month: string, cents: number) =>
    to.set(month, (to.get(month) ?? 0) + cents);
  for (const p of input.payments) {
    if (p.paidAt) add(collected, parisMonth(new Date(p.paidAt)), p.amountCents);
  }
  for (const i of input.invoices) add(margin, i.issuedOn.slice(0, 7), i.htCents);
  for (const e of input.expenses) add(margin, e.issuedOn.slice(0, 7), -e.htCents);
  return months.map((month) => ({
    month,
    collectedCents: collected.get(month) ?? 0,
    marginCents: margin.get(month) ?? 0,
    current: month === current,
  }));
}
