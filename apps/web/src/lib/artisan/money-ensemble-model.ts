/**
 * Contenu de la « Vue d'ensemble » d'Argent (lot 102, F-246, ADR 0444) : les calculs viennent de
 * @menao/core (moneyEnsemble, dashboardActivity) ; ici, seulement la mise en forme des lignes.
 */
import {
  activityCurrentMonth,
  activityInputFromRows,
  activityYear,
  activityYears,
  chantierProfitList,
  dashboardActivity,
  moneyEnsemble,
  parseChantierProfits,
  previousMonthCents,
  type PaymentKind,
} from "@menao/core";
import { RECENT_QUOTES, type MoneyEnsembleData } from "./money-data";

export type RecentQuoteState = "brouillon" | "envoye" | "signe" | "refuse" | "revision_demandee";

/** Dernier paiement reçu, pour la carte « Paiement reçu ». */
export type ReceivedPayment = {
  id: string;
  amountCents: number;
  paidAt: string;
  kind: PaymentKind;
  chantierId: string;
  chantierTitle: string | null;
  clientName: string | null;
};

const fullName = (first: string | null, last: string | null) =>
  [first, last].filter(Boolean).join(" ") || null;

export function moneyEnsembleModel(data: MoneyEnsembleData, now: Date, yearParam: string | null) {
  const paid = data.payments.filter((p) => p.status === "paye");
  const received = paid.map((p) => ({ amountCents: p.amount_cents, paidAt: p.paid_at }));
  const ensemble = moneyEnsemble(
    {
      payments: received,
      invoices: data.invoices.map((i) => ({ issuedOn: i.issued_on, htCents: i.total_ht_cents })),
      expenses: data.expenses.map((e) => ({ issuedOn: e.issued_on, htCents: e.total_ht_cents })),
    },
    now,
  );
  const activityInput = activityInputFromRows({
    payments: data.payments,
    quotes: data.quotes,
    chantiers: data.chantiers,
  });
  const years = activityYears(activityInput.payments, now);
  const year = activityYear(yearParam, years);
  const activity = dashboardActivity(activityInput, year, now);

  const byId = new Map(data.chantiers.map((c) => [c.chantier_id, c]));
  const shown = data.quotes.filter((q) => q.status !== "remplace");
  const counts = { brouillon: 0, envoye: 0, signe: 0, refuse: 0 };
  for (const q of shown) {
    if (q.status in counts) counts[q.status as keyof typeof counts] += 1;
  }
  const recentQuotes = shown.slice(0, RECENT_QUOTES).map((q) => {
    const chantier = byId.get(q.chantier_id);
    return {
      quoteId: q.quote_id,
      chantierId: q.chantier_id,
      status: q.status as RecentQuoteState,
      title: q.title,
      clientName: q.client_name,
      sentAt: q.sent_at,
      lineCount: q.line_count,
      totalTtcCents: q.total_ttc_cents,
      tradeCode: chantier?.trade_code ?? null,
      photoUrl: chantier?.photo_path ? (data.photoUrls[chantier.photo_path] ?? null) : null,
    };
  });

  const last = paid
    .filter((p): p is typeof p & { paid_at: string } => Boolean(p.paid_at))
    .sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at))[0];
  const lastChantier = last ? byId.get(last.chantier_id) : undefined;
  const lastPayment: ReceivedPayment | null = last
    ? {
        id: last.id,
        amountCents: last.amount_cents,
        paidAt: last.paid_at,
        kind: last.kind,
        chantierId: last.chantier_id,
        chantierTitle: lastChantier?.title ?? null,
        clientName: lastChantier
          ? fullName(lastChantier.client_first_name, lastChantier.client_last_name)
          : null,
      }
    : null;

  return {
    ensemble,
    /** Encaissé du mois précédent entier (ligne sous la comparaison). */
    previousCents: previousMonthCents(received, now),
    figures: {
      upcoming: {
        cents: activity.upcomingCents,
        count: activity.inProgress.filter((c) => c.totalCents > c.paidCents).length,
      },
      pending: {
        cents: activity.quotes.pendingTotalCents,
        count: activity.quotes.pending.length,
      },
      toCollect: { cents: activity.toCollectCents, count: activity.receivables.length },
    },
    quoteCounts: counts,
    recentQuotes,
    /** « Marge de mes chantiers » (F-301) : chantiers qui ont des dépenses rattachées. */
    chantierProfits: chantierProfitList(parseChantierProfits(data.profits), data.chantiers),
    lastPayment,
    revenue: {
      activity,
      years,
      currentMonth: activityCurrentMonth(year, now),
    },
  };
}
