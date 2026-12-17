import { describe, expect, it } from "vitest";
import { refundsToCredit } from "../src/stripe-refund";

describe("remboursements faits dans Stripe (lot 118)", () => {
  it("garde les remboursements réussis, hors ceux lancés depuis MENAO", () => {
    expect(
      refundsToCredit([
        { id: "re_1", amount: 5500, status: "succeeded", payment_intent: "pi_1", metadata: {} },
        { id: "re_2", amount: 100, status: "succeeded", payment_intent: { id: "pi_1" } },
        {
          id: "re_3",
          amount: 300,
          status: "succeeded",
          payment_intent: "pi_1",
          metadata: { menao_invoice_id: "x" },
        },
        { id: "re_4", amount: 200, status: "pending", payment_intent: "pi_1" },
        { id: "re_5", amount: 0, status: "succeeded", payment_intent: "pi_1" },
        { id: "re_6", amount: 10, status: "succeeded", payment_intent: null },
      ]),
    ).toEqual([
      { refundId: "re_1", paymentIntentId: "pi_1", amountCents: 5500 },
      { refundId: "re_2", paymentIntentId: "pi_1", amountCents: 100 },
    ]);
  });
});
