/**
 * Contenu de la « Vue d'ensemble » d'Argent (lot 102, F-246, ADR 0444) : les calculs viennent de
 * @menao/core (moneyEnsemble, dashboardActivity) ; ici, seulement la mise en forme des lignes.
 */
import {
  activityInputFromRows,
  activityYear,
  activityYears,
  chantierProfitList,
  collectedMoney,
  dashboardActivity,
  marginInvoices,
  moneyEnsemble,
  moneyMonths,
  parseChantierProfits,
  quotesToFollow,
  type PaymentKind,
} from "@menao/core";
import type { MoneyEnsembleData } from "./money-data";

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
  const money = {
    // Factures libres et situations réglées comprises, avoirs déduits (F-491).
    payments: collectedMoney(data.payments, data.invoices),
    invoices: marginInvoices(data.invoices),
    expenses: data.expenses.map((e) => ({ issuedOn: e.issued_on, htCents: e.total_ht_cents })),
  };
  const ensemble = moneyEnsemble(money, now);
  const activityInput = activityInputFromRows({
    payments: data.payments,
    quotes: data.quotes,
    chantiers: data.chantiers,
    invoices: data.invoices,
    amendments: data.amendments,
    retentions: data.retentions,
  });
  const years = activityYears(money.payments, now);
  const activity = dashboardActivity(activityInput, activityYear(null, years), now);
  // Graphique : les douze derniers mois, ou l'année choisie.
  const year = yearParam ? activityYear(yearParam, years) : null;

  const byId = new Map(data.chantiers.map((c) => [c.chantier_id, c]));
  const shown = data.quotes.filter((q) => q.status !== "remplace");
  const counts = { brouillon: 0, envoye: 0, signe: 0, refuse: 0 };
  for (const q of shown) {
    if (q.status in counts) counts[q.status as keyof typeof counts] += 1;
  }
  // « À faire rentrer » (F-454) : devis à modifier, à relancer ou à terminer.
  const follow = quotesToFollow(
    data.quotes.map((q) => ({
      quoteId: q.quote_id,
      chantierId: q.chantier_id,
      status: q.status as string,
      chantierStatus: byId.get(q.chantier_id)?.status ?? null,
      title: q.title,
      clientName: q.client_name as string | null,
      sentAt: q.sent_at as string | null,
      totalTtcCents: q.line_count > 0 ? q.total_ttc_cents : null,
      remindedAt: data.reminders?.[q.quote_id],
    })),
  );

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
    figures: {
      upcoming: {
        cents: activity.upcomingCents,
        count: activity.inProgress.filter((c) => c.remainingCents > 0).length,
      },
      pending: {
        cents: activity.quotes.pendingTotalCents,
        count: activity.quotes.pending.length,
      },
      toCollect: { cents: activity.toCollectCents, count: activity.receivables.length },
    },
    quoteCounts: counts,
    signature: {
      rate: activity.quotes.signRate,
      averageCents: activity.quotes.averageSignedCents,
    },
    follow,
    /** « Marge de mes chantiers » (F-301) : chantiers qui ont des dépenses rattachées. */
    chantierProfits: chantierProfitList(parseChantierProfits(data.profits), data.chantiers),
    lastPayment,
    chart: { months: moneyMonths(money, now, year), year, years },
  };
}
