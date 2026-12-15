import { describe, expect, it } from "vitest";
import {
  balanceBeforeAmendmentCents,
  parseAmendmentState,
  pendingRefunds,
} from "./amendment-state";

describe("état d'un avenant (lot 112 F2)", () => {
  it("lit l'acompte demandé d'un avenant signé", () => {
    const state = parseAmendmentState({
      status: "signe",
      signed_at: "2027-01-06T10:00:00Z",
      payment_mode: "acompte",
      deposit_percent: 30,
      deposit_cents: 52_470,
      to_balance_cents: 122_430,
      deposit: {
        amount_cents: 52_470,
        status: "a_payer",
        can_pay: true,
        payment_id: "p1",
        paid_on: null,
        method: null,
        invoice_id: null,
        invoice_numero: null,
      },
      credit_notes: [],
    });
    expect(state).toMatchObject({
      paymentMode: "acompte",
      depositPercent: 30,
      depositCents: 52_470,
      toBalanceCents: 122_430,
      deposit: { amountCents: 52_470, status: "a_payer", canPay: true },
      refund: null,
    });
  });

  it("lit le trop-perçu et les avoirs encore à rembourser", () => {
    const state = parseAmendmentState({
      status: "signe",
      payment_mode: "solde",
      deposit_percent: null,
      deposit_cents: 0,
      to_balance_cents: -163_790,
      credit_notes: [
        {
          invoice_id: "i1",
          numero: "AV-2027-0001",
          issued_on: "2027-01-27",
          amount_cents: 51_790,
          credited_numero: "FAC-2027-0004",
          refund_status: "a_rembourser",
          refunded_on: null,
          refund_method: null,
        },
        { numero: "sans identifiant" },
      ],
      refund: { amount_cents: 51_790, status: "a_rembourser", can_refund_by_card: true },
    });
    expect(state?.deposit).toBeNull();
    expect(state?.paymentMode).toBe("solde");
    expect(state?.creditNotes).toHaveLength(1);
    expect(pendingRefunds(state).map((n) => n.invoiceId)).toEqual(["i1"]);
    expect(state?.refund).toEqual({
      amountCents: 51_790,
      status: "a_rembourser",
      refundedOn: null,
      canRefundByCard: true,
    });
    // Maquette : reste 1 120,00 € avant l'avenant de −1 637,90 € TTC, avoir de 517,90 €.
    expect(balanceBeforeAmendmentCents(51_790, -163_790)).toBe(112_000);
  });

  it("ignore un état absent", () => {
    expect(parseAmendmentState(null)).toBeNull();
    expect(pendingRefunds(null)).toEqual([]);
  });
});
