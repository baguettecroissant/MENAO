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
    /** Paiements reçus seulement. */
    payments: readonly { amountCents: number; paidAt: string | null }[];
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
