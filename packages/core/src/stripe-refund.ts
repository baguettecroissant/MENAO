/**
 * Remboursements faits directement dans Stripe (lot 118, ADR 0502) : lesquels donnent un avoir
 * automatique. Ceux lancés depuis MENAO (trop-perçu d'un avenant, métadonnée menao_invoice_id)
 * ont déjà le leur ; seuls les remboursements réussis comptent (une carte peut être en attente).
 */
export type StripeRefundLike = {
  id: string;
  amount: number;
  status: string | null;
  payment_intent: string | { id: string } | null;
  metadata?: Record<string, string> | null;
};

export type RefundToCredit = { refundId: string; paymentIntentId: string; amountCents: number };

export function refundsToCredit(refunds: readonly StripeRefundLike[]): RefundToCredit[] {
  return refunds.flatMap((r) => {
    const paymentIntentId =
      typeof r.payment_intent === "string" ? r.payment_intent : (r.payment_intent?.id ?? null);
    if (r.status !== "succeeded" || r.metadata?.menao_invoice_id || !paymentIntentId) return [];
    if (!Number.isInteger(r.amount) || r.amount <= 0) return [];
    return [{ refundId: r.id, paymentIntentId, amountCents: r.amount }];
  });
}
