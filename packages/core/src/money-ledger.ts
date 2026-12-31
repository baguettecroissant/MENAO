/**
 * L'argent de l'artisan tel que la base le compte (F-491), pour que « Encaissé », « À venir » et
 * « Soldes à réclamer » disent la même chose que le suivi, les relances et les factures. Mêmes
 * règles que `app.money_month` (encaissé), `app.quote_balance` et `app.balance_due_cents` (reste
 * dû), qui font foi. Montants en centimes entiers (CLAUDE.md règle 5).
 */
import { balanceRetentionCents } from "./retention";

/** Colonnes de `invoices` dont ces calculs ont besoin. */
export const LEDGER_INVOICE_COLUMNS =
  "id, quote_id, kind, issued_on, paid_on, total_ht_cents, total_ttc_cents, retention_cents, credited_invoice_id, amendment_id, stripe_refund_id";

/** Ligne de `payments`. */
export type LedgerPayment = {
  quote_id: string;
  kind: string;
  status: string;
  amount_cents: number;
  paid_at: string | null;
};

/** Ligne de `invoices` ; un avoir est enregistré en positif. */
export type LedgerInvoice = {
  id: string;
  quote_id: string | null;
  kind: string;
  issued_on: string;
  paid_on: string | null;
  total_ht_cents: number;
  total_ttc_cents: number;
  retention_cents: number;
  credited_invoice_id: string | null;
  amendment_id: string | null;
  stripe_refund_id: string | null;
};

export type MoneyLedger = {
  payments: readonly LedgerPayment[];
  invoices: readonly LedgerInvoice[];
  /** Avenants signés. */
  amendments: readonly { quote_id: string; total_ttc_cents: number }[];
  /** Devis signés avec une retenue de garantie, et son taux. */
  retentions: readonly { id: string; retention_percent: number | null }[];
};

/** Argent reçu : combien, et quand (instant du paiement ou jour du règlement noté). */
export type CollectedMoney = { amountCents: number; paidAt: string };

const sum = <T>(rows: readonly T[], centsOf: (row: T) => number) =>
  rows.reduce((total, row) => total + centsOf(row), 0);

/**
 * Encaissé : paiements reçus, plus factures libres et situations réglées (TTC − retenue − avoirs).
 * Les autres factures sont celles d'un paiement, déjà compté.
 */
export function collectedMoney(
  payments: readonly Pick<LedgerPayment, "status" | "amount_cents" | "paid_at">[],
  invoices: readonly LedgerInvoice[],
): CollectedMoney[] {
  const credited = new Map<string, number>();
  for (const i of invoices) {
    if (i.credited_invoice_id) {
      credited.set(
        i.credited_invoice_id,
        (credited.get(i.credited_invoice_id) ?? 0) + i.total_ttc_cents,
      );
    }
  }
  return [
    ...payments.flatMap((p) =>
      p.status === "paye" && p.paid_at ? [{ amountCents: p.amount_cents, paidAt: p.paid_at }] : [],
    ),
    ...invoices.flatMap((i) => {
      if ((i.kind !== "libre" && i.kind !== "situation") || !i.paid_on) return [];
      const amountCents = i.total_ttc_cents - i.retention_cents - (credited.get(i.id) ?? 0);
      return amountCents === 0 ? [] : [{ amountCents, paidAt: i.paid_on }];
    }),
  ];
}

/** Factures HT pour la marge : un avoir se retire. */
export function marginInvoices(
  invoices: readonly Pick<LedgerInvoice, "kind" | "issued_on" | "total_ht_cents">[],
): { issuedOn: string; htCents: number }[] {
  return invoices.map((i) => ({
    issuedOn: i.issued_on,
    htCents: i.kind === "avoir" ? -i.total_ht_cents : i.total_ht_cents,
  }));
}

/**
 * Devis signé : total du chantier (avenants signés compris) et reste dû. Du reste dû sont retirés
 * les paiements reçus, les situations facturées (à encaisser de leur côté), les avoirs et la
 * retenue de garantie, qui n'est due qu'un an après la réception.
 */
export function quoteDues(
  quote: { quote_id: string; total_ttc_cents: number },
  ledger: MoneyLedger,
): { contractCents: number; dueCents: number } {
  const invoices = ledger.invoices.filter((i) => i.quote_id === quote.quote_id);
  const situations = invoices.filter((i) => i.kind === "situation");
  const credits = invoices.filter((i) => i.kind === "avoir");
  // Remboursement par carte : l'argent est déjà rendu, le reste dû ne change pas.
  const reductions = credits.filter((i) => !i.amendment_id && !i.stripe_refund_id);
  const contractCents =
    quote.total_ttc_cents +
    sum(
      ledger.amendments.filter((a) => a.quote_id === quote.quote_id),
      (a) => a.total_ttc_cents,
    );
  const balanceCents =
    contractCents -
    sum(
      ledger.payments.filter(
        (p) => p.quote_id === quote.quote_id && p.status === "paye" && p.kind !== "retenue",
      ),
      (p) => p.amount_cents,
    ) -
    sum(
      invoices.filter((i) => i.kind === "solde"),
      (i) => i.retention_cents,
    ) -
    sum(situations, (i) => i.total_ttc_cents) -
    // Un avoir sur une situation réduit la situation, pas le solde.
    sum(
      reductions.filter((a) => !situations.some((s) => s.id === a.credited_invoice_id)),
      (a) => a.total_ttc_cents,
    ) +
    // Trop-perçu d'un avenant : à rendre au client, il ne solde rien.
    sum(
      credits.filter((i) => i.amendment_id),
      (i) => i.total_ttc_cents,
    );
  const percent = ledger.retentions.find((r) => r.id === quote.quote_id)?.retention_percent ?? null;
  if (percent === null) return { contractCents, dueCents: balanceCents };
  const { cents } = balanceRetentionCents({
    percent,
    contractTtcCents: contractCents - sum(reductions, (a) => a.total_ttc_cents),
    previousCents: sum(
      invoices.filter((i) => i.kind === "situation" || i.kind === "solde"),
      (i) => i.retention_cents,
    ),
    balanceTtcCents: balanceCents,
  });
  return { contractCents, dueCents: balanceCents - cents };
}
