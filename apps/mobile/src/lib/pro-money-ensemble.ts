import {
  activityInputFromRows,
  activityYears,
  dashboardActivity,
  exampleActivityInput,
  exampleExpenses,
  marginInvoices,
  moneyEnsemble,
  parisMonth,
  quotesToFollow,
  type ChantierProfitLine,
  type CollectedMoney,
  type MoneyEnsemble,
} from "@menao/core";
import { allRows } from "./all-rows";
import { loadChantierProfitList } from "./chantier-profit";
import { exampleQuoteList } from "./example-data";
import { examplesActive } from "./examples";
import { loadMoneyLedger } from "./money-ledger";
import type { ArtisanQuote } from "./pro-documents";
import { supabase } from "./supabase";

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

/** Argent reçu, factures (avoirs en négatif) et dépenses HT : de quoi dessiner les mois (`moneyMonths`). */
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
  input: Omit<ReturnType<typeof activityInputFromRows>, "collected"> & {
    collected?: CollectedMoney[];
  },
  quotes: readonly ArtisanQuote[],
  invoices: MoneyRows["invoices"] | null,
  expenses: MoneyRows["expenses"] | null,
  now: Date,
  chantierProfits: ChantierProfitLine[] = [],
): MoneyEnsembleData {
  const activity = dashboardActivity(input, Number(parisMonth(now).slice(0, 4)), now);
  const money: MoneyRows = {
    // Factures libres et situations réglées comprises ; les exemples n'ont que des paiements.
    payments: input.collected ?? input.payments.filter((p) => p.status === "paye"),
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
    years: activityYears(money.payments, now),
    upcoming: {
      cents: activity.upcomingCents,
      count: activity.inProgress.filter((c) => c.remainingCents > 0).length,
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
  const [ledger, quotes, chantiers, expenses] = await Promise.all([
    loadMoneyLedger(),
    supabase.rpc("artisan_quotes"),
    supabase.rpc("artisan_chantiers"),
    allRows((from, to) =>
      supabase
        .from("expenses")
        .select("issued_on, total_ht_cents")
        .order("issued_on", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);
  if (!ledger || quotes.error || chantiers.error) return null;
  const chantierProfits = await loadChantierProfitList(chantiers.data ?? []);
  return build(
    activityInputFromRows({
      ...ledger,
      quotes: quotes.data ?? [],
      chantiers: chantiers.data ?? [],
    }),
    (quotes.data ?? []) as ArtisanQuote[],
    marginInvoices(ledger.invoices),
    expenses?.map((e) => ({ issuedOn: e.issued_on, htCents: e.total_ht_cents })) ?? null,
    now,
    chantierProfits,
  );
}
