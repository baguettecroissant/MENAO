import type { AmendmentPaymentMode } from "@menao/core";
import type { Database } from "@menao/db";

/**
 * État d'un avenant envoyé ou signé (lot 112 F2, F-296) : paiement choisi, acompte et trop-perçu,
 * tels que la base les calcule (`state` de amendment_document). Lecture pure, testée.
 */

type AmendmentStatus = Database["public"]["Enums"]["amendment_status"];

const num = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0));
const str = (value: unknown) => (typeof value === "string" && value ? value : null);
const obj = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const DEPOSIT_STATUSES = ["a_payer", "en_cours", "paye", "au_solde"] as const;

/** Acompte d'un avenant signé (lot 112 F2), tel que la base le calcule (`app.amendment_state`). */
export type AmendmentDeposit = {
  amountCents: number;
  /** À payer, paiement en cours, payé, ou compris dans le solde (après la réception). */
  status: "a_payer" | "en_cours" | "paye" | "au_solde";
  canPay: boolean;
  paidOn: string | null;
  method: string | null;
  invoiceId: string | null;
  invoiceNumero: string | null;
};

/** Avoir de trop-perçu émis à la signature d'un avenant (lot 112 F2). */
export type AmendmentCreditNote = {
  invoiceId: string;
  numero: string;
  issuedOn: string | null;
  amountCents: number;
  creditedNumero: string | null;
  refundStatus: "a_rembourser" | "rembourse" | null;
  refundedOn: string | null;
  refundMethod: string | null;
};

/** Trop-perçu à rembourser au client, en tout (lot 112 F2). */
export type AmendmentRefund = {
  amountCents: number;
  status: "a_rembourser" | "rembourse";
  refundedOn: string | null;
  /** Un paiement par carte via MENAO existe : « Rembourser par carte » possible. */
  canRefundByCard: boolean;
};

/** État d'un avenant envoyé ou signé : paiement choisi, acompte et trop-perçu (`state`). */
export type AmendmentState = {
  status: AmendmentStatus;
  signedAt: string | null;
  paymentMode: AmendmentPaymentMode;
  depositPercent: number | null;
  depositCents: number;
  toBalanceCents: number;
  deposit: AmendmentDeposit | null;
  creditNotes: AmendmentCreditNote[];
  refund: AmendmentRefund | null;
};

/** Lecture de `state` (amendment_document, lot 112 F2) ; null si absent. */
export function parseAmendmentState(raw: unknown): AmendmentState | null {
  const s = obj(raw);
  if (!s) return null;
  const d = obj(s.deposit);
  const r = obj(s.refund);
  const depositStatus = DEPOSIT_STATUSES.find((v) => v === d?.status) ?? "a_payer";
  return {
    status: (str(s.status) ?? "envoye") as AmendmentStatus,
    signedAt: str(s.signed_at),
    paymentMode: s.payment_mode === "acompte" ? "acompte" : "solde",
    depositPercent: s.deposit_percent == null ? null : num(s.deposit_percent),
    depositCents: num(s.deposit_cents),
    toBalanceCents: num(s.to_balance_cents),
    deposit: d
      ? {
          amountCents: num(d.amount_cents),
          status: depositStatus,
          canPay: d.can_pay === true,
          paidOn: str(d.paid_on),
          method: str(d.method),
          invoiceId: str(d.invoice_id),
          invoiceNumero: str(d.invoice_numero),
        }
      : null,
    creditNotes: (Array.isArray(s.credit_notes) ? s.credit_notes : []).flatMap((raw) => {
      const n = obj(raw);
      const invoiceId = str(n?.invoice_id);
      if (!n || !invoiceId) return [];
      return [
        {
          invoiceId,
          numero: str(n.numero) ?? "",
          issuedOn: str(n.issued_on),
          amountCents: num(n.amount_cents),
          creditedNumero: str(n.credited_numero),
          refundStatus:
            n.refund_status === "a_rembourser" || n.refund_status === "rembourse"
              ? n.refund_status
              : null,
          refundedOn: str(n.refunded_on),
          refundMethod: str(n.refund_method),
        },
      ];
    }),
    refund:
      r && num(r.amount_cents) > 0
        ? {
            amountCents: num(r.amount_cents),
            status: r.status === "rembourse" ? "rembourse" : "a_rembourser",
            refundedOn: str(r.refunded_on),
            canRefundByCard: r.can_refund_by_card === true,
          }
        : null,
  };
}

/** Avoirs de trop-perçu encore à rembourser (un remboursement par avoir). */
export const pendingRefunds = (state: AmendmentState | null) =>
  (state?.creditNotes ?? []).filter((n) => n.refundStatus === "a_rembourser");

/**
 * Reste à facturer juste avant l'avenant qui a créé le trop-perçu : après l'avenant, le reste
 * valait −trop-perçu (l'avoir le ramène à zéro).
 */
export const balanceBeforeAmendmentCents = (refundCents: number, amendmentTtcCents: number) =>
  -refundCents - amendmentTtcCents;
