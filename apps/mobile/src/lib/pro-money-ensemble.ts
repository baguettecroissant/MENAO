import {
  activityInputFromRows,
  activityYears,
  dashboardActivity,
  exampleActivityInput,
  exampleExpenses,
  moneyEnsemble,
  parisMonth,
  quotesToFollow,
  type ChantierProfitLine,
  type MoneyEnsemble,
} from "@menao/core";
import { loadChantierProfitList } from "./chantier-profit";
import { exampleQuoteList } from "./example-data";
import { examplesActive } from "./examples";
import type { ArtisanQuote } from "./pro-documents";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/** Devis de « À faire rentrer » : à modifier, à relancer ou à terminer. */
export type FollowedQuote = {
  quoteId: string;
  chantierId: string;
  status: string;
  chantierStatus: string | null;
  title: string;
  clientName: string | null;
  sentAt: string | null;
  totalTtcCents: number | null;
};

/** Paiements reçus, factures et dépenses HT : de quoi dessiner les mois (`moneyMonths`). */
export type MoneyRows = {
  payments: { amountCents: number; paidAt: string | null }[];
  invoices: { issuedOn: string; htCents: number }[];
  expenses: { issuedOn: string; htCents: number }[];
};

const QUOTE_STATES = ["brouillon", "envoye", "signe", "refuse"] as const;
export type QuoteState = (typeof QUOTE_STATES)[number];

/**
 * « Vue d'ensemble » de l'onglet Argent (lot 101, F-245 ; simplifiée par F-455, comme le site) :
 * encaissé et marge mois par mois, devis à faire avancer, argent à venir, devis en attente de
 * signature, soldes à réclamer, taux de signature et marges. Calculs de @menao/core, sur les mêmes
 * lignes que l'accueil.
 */
export type MoneyEnsembleData = {
  ensemble: MoneyEnsemble;
  money: MoneyRows;
  /** Années où de l'argent est rentré, la plus récente d'abord. */
  years: number[];
  /** Reste dû sur les devis signés des chantiers en cours. */
  upcoming: { cents: number; count: number };
  /** Devis envoyés, en attente de signature. */
  pending: { cents: number; count: number };
  /** Chantiers réceptionnés pas encore soldés. */
  toCollect: { cents: number; count: number };
  signature: { rate: number | null; averageCents: number | null };
  quoteCounts: Record<QuoteState, number>;
  follow: FollowedQuote[];
  /** Factures et dépenses lues : sinon la marge n'est pas montrée. */
  marginKnown: boolean;
  /** « Marge de mes chantiers » (F-301, ADR 0494) : chantiers qui ont des dépenses rattachées. */
  chantierProfits: ChantierProfitLine[];
};

function build(
  input: ReturnType<typeof activityInputFromRows>,
  quotes: readonly ArtisanQuote[],
  invoices: MoneyRows["invoices"] | null,
  expenses: MoneyRows["expenses"] | null,
  now: Date,
  chantierProfits: ChantierProfitLine[] = [],
): MoneyEnsembleData {
  const activity = dashboardActivity(input, Number(parisMonth(now).slice(0, 4)), now);
  const money: MoneyRows = {
    payments: input.payments
      .filter((p) => p.status === "paye")
      .map((p) => ({ amountCents: p.amountCents, paidAt: p.paidAt })),
    invoices: invoices ?? [],
    expenses: expenses ?? [],
  };
  const chantierStatus = new Map(input.chantiers.map((c) => [c.chantierId, c.status as string]));
  const quoteCounts: Record<QuoteState, number> = { brouillon: 0, envoye: 0, signe: 0, refuse: 0 };
  for (const q of quotes) {
    const state = QUOTE_STATES.find((s) => s === q.status);
    if (state) quoteCounts[state] += 1;
  }
  return {
    ensemble: moneyEnsemble(money, now),
    money,
    years: activityYears(input.payments, now),
    upcoming: {
      cents: activity.upcomingCents,
      count: activity.inProgress.filter((c) => c.totalCents > c.paidCents).length,
    },
    pending: { cents: activity.quotes.pendingTotalCents, count: activity.quotes.pending.length },
    toCollect: { cents: activity.toCollectCents, count: activity.receivables.length },
    signature: {
      rate: activity.quotes.signRate,
      averageCents: activity.quotes.averageSignedCents,
    },
    quoteCounts,
    follow: quotesToFollow(
      quotes.map((q) => ({
        quoteId: q.quote_id,
        chantierId: q.chantier_id,
        status: q.status as string,
        chantierStatus: chantierStatus.get(q.chantier_id) ?? null,
        title: q.title,
        clientName: q.client_name as string | null,
        sentAt: q.sent_at,
        totalTtcCents: q.line_count > 0 ? q.total_ttc_cents : null,
      })),
    ),
    marginKnown: invoices !== null && expenses !== null,
    chantierProfits,
  };
}

/** Null en cas d'erreur. */
export async function loadMoneyEnsemble(): Promise<MoneyEnsembleData | null> {
  const now = new Date();
  if (examplesActive()) {
    // Les factures d'exemple n'ont pas de montant HT : la marge reste masquée.
    return build(
      exampleActivityInput(now),
      exampleQuoteList(now),
      null,
      exampleExpenses(now).map((e) => ({ issuedOn: e.issued_on, htCents: e.total_ht_cents })),
      now,
    );
  }
  const artisanId = await myArtisanKey();
  const [payments, quotes, chantiers, invoices, expenses] = await Promise.all([
    supabase.from("payments").select("chantier_id, quote_id, kind, status, amount_cents, paid_at"),
    supabase.rpc("artisan_quotes"),
    supabase.rpc("artisan_chantiers"),
    // Les plus récentes d'abord : au-delà de la limite de lecture, ce sont les vieilles qui manquent.
    supabase
      .from("invoices")
      .select("issued_on, total_ht_cents")
      .eq("artisan_id", artisanId)
      .order("issued_on", { ascending: false }),
    supabase
      .from("expenses")
      .select("issued_on, total_ht_cents")
      .order("issued_on", { ascending: false }),
  ]);
  if (payments.error || quotes.error || chantiers.error) return null;
  const chantierProfits = await loadChantierProfitList(chantiers.data ?? []);
  return build(
    activityInputFromRows({
      payments: payments.data ?? [],
      quotes: quotes.data ?? [],
      chantiers: chantiers.data ?? [],
    }),
    (quotes.data ?? []) as ArtisanQuote[],
    invoices.error
      ? null
      : (invoices.data ?? []).map((i) => ({ issuedOn: i.issued_on, htCents: i.total_ht_cents })),
    expenses.error
      ? null
      : (expenses.data ?? []).map((e) => ({ issuedOn: e.issued_on, htCents: e.total_ht_cents })),
    now,
    chantierProfits,
  );
}
