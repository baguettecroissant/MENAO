import {
  activityInputFromRows,
  dashboardActivity,
  exampleActivityInput,
  exampleChantierRows,
  exampleExpenses,
  moneyEnsemble,
  parisMonth,
  type ChantierProfitLine,
  type MoneyEnsemble,
} from "@menao/core";
import { loadChantierProfitList } from "./chantier-profit";
import { examplesActive } from "./examples";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/**
 * « Vue d'ensemble » de l'onglet Argent (lot 101, F-245, ADR 0443) : encaissé du mois et barres,
 * argent à venir sur les devis signés, devis en attente de signature, dépenses et marge du mois.
 * Calculs de @menao/core (moneyEnsemble, dashboardActivity), sur les mêmes lignes que l'accueil.
 */
export type MoneyEnsembleData = {
  ensemble: MoneyEnsemble;
  /** Reste dû sur les devis signés des chantiers en cours. */
  upcoming: { cents: number; count: number };
  /** Devis envoyés, en attente de signature. */
  pending: { cents: number; count: number };
  /** Dépenses lues (sinon les cartes Dépenses et Marge sont masquées). */
  expensesKnown: boolean;
  /** « Marge de mes chantiers » (F-301, ADR 0494) : chantiers qui ont des dépenses rattachées. */
  chantierProfits: ChantierProfitLine[];
};

function build(
  input: ReturnType<typeof activityInputFromRows>,
  invoices: readonly { issuedOn: string; htCents: number }[],
  expenses: readonly { issuedOn: string; htCents: number }[] | null,
  now: Date,
  chantierProfits: ChantierProfitLine[] = [],
): MoneyEnsembleData {
  const activity = dashboardActivity(input, Number(parisMonth(now).slice(0, 4)), now);
  return {
    ensemble: moneyEnsemble(
      {
        payments: input.payments
          .filter((p) => p.status === "paye")
          .map((p) => ({ amountCents: p.amountCents, paidAt: p.paidAt })),
        invoices,
        expenses: expenses ?? [],
      },
      now,
    ),
    upcoming: {
      cents: activity.upcomingCents,
      count: activity.inProgress.filter((c) => c.totalCents > c.paidCents).length,
    },
    pending: { cents: activity.quotes.pendingTotalCents, count: activity.quotes.pending.length },
    expensesKnown: expenses !== null,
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
      [],
      exampleExpenses(now).map((e) => ({ issuedOn: e.issued_on, htCents: e.total_ht_cents })),
      now,
    );
  }
  const monthStart = `${parisMonth(now)}-01`;
  const artisanId = await myArtisanKey();
  const [payments, quotes, chantiers, invoices, expenses] = await Promise.all([
    supabase.from("payments").select("chantier_id, quote_id, kind, status, amount_cents, paid_at"),
    supabase.rpc("artisan_quotes"),
    supabase.rpc("artisan_chantiers"),
    supabase
      .from("invoices")
      .select("issued_on, total_ht_cents")
      .eq("artisan_id", artisanId)
      .gte("issued_on", monthStart),
    supabase.from("expenses").select("issued_on, total_ht_cents").gte("issued_on", monthStart),
  ]);
  if (payments.error || quotes.error || chantiers.error) return null;
  const chantierProfits = await loadChantierProfitList(chantiers.data ?? []);
  return build(
    activityInputFromRows({
      payments: payments.data ?? [],
      quotes: quotes.data ?? [],
      chantiers: chantiers.data ?? [],
    }),
    (invoices.data ?? []).map((i) => ({ issuedOn: i.issued_on, htCents: i.total_ht_cents })),
    expenses.error || invoices.error
      ? null
      : (expenses.data ?? []).map((e) => ({ issuedOn: e.issued_on, htCents: e.total_ht_cents })),
    now,
    chantierProfits,
  );
}

/** Vignette d'un chantier : dernière photo du journal (lien signé) et métier. */
export type ChantierThumb = { url: string | null; tradeCode: string | null };

/**
 * Vignettes des chantiers pour la liste des devis (lot 101) : `artisan_chantiers` donne le métier
 * et la dernière photo du journal, signée par un seul appel. Carte vide en cas d'erreur.
 */
export async function loadChantierThumbs(): Promise<Map<string, ChantierThumb>> {
  if (examplesActive()) {
    return new Map(
      exampleChantierRows().map((c) => [c.chantier_id, { url: null, tradeCode: c.trade_code }]),
    );
  }
  const { data, error } = await supabase.rpc("artisan_chantiers");
  if (error) return new Map();
  const paths = [...new Set((data ?? []).flatMap((c) => (c.photo_path ? [c.photo_path] : [])))];
  const signed = paths.length
    ? ((await supabase.storage.from("chantier-photos").createSignedUrls(paths, 3600)).data ?? [])
    : [];
  const urls = new Map(
    signed.flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl]] : [])),
  );
  return new Map(
    (data ?? []).map((c) => [
      c.chantier_id,
      {
        url: c.photo_path ? (urls.get(c.photo_path) ?? null) : null,
        tradeCode: c.trade_code ?? null,
      },
    ]),
  );
}
