import { describe, expect, it } from "vitest";
import { moneyEnsemble } from "../src";

describe("vue d'ensemble de l'argent (lot 101)", () => {
  const now = new Date("2026-12-07T10:00:00Z");
  const payments = [
    { amountCents: 300_000, paidAt: "2026-10-05T10:00:00Z" },
    { amountCents: 200_000, paidAt: "2026-11-03T10:00:00Z" },
    { amountCents: 200_000, paidAt: "2026-11-28T10:00:00Z" },
    { amountCents: 440_000, paidAt: "2026-12-04T10:00:00Z" },
    { amountCents: 999_000, paidAt: null },
  ];

  it("compare le mois en cours au mois précédent entier", () => {
    const e = moneyEnsemble({ payments, invoices: [], expenses: [] }, now);
    expect(e.month).toBe("2026-12");
    expect(e.monthCents).toBe(440_000);
    expect(e.previousMonth).toBe("2026-11");
    expect(e.against).toEqual({ kind: "depasse", percent: 110 });
  });

  it("totalise depuis la première barre", () => {
    const e = moneyEnsemble({ payments, invoices: [], expenses: [] }, now);
    expect(e.bars.map((b) => b.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(e.since).toEqual({ month: "2026-10", cents: 1_140_000, count: 4 });
  });

  it("ne donne rien depuis la première barre sans paiement", () => {
    const e = moneyEnsemble({ payments: [], invoices: [], expenses: [] }, now);
    expect(e.since).toBeNull();
    expect(e.against).toBeNull();
    expect(e.bars).toEqual([{ month: "2026-12", cents: 0, current: true }]);
  });

  it("calcule la marge et compte les dépenses du mois", () => {
    const e = moneyEnsemble(
      {
        payments,
        invoices: [{ issuedOn: "2026-12-04", htCents: 366_667 }],
        expenses: [
          { issuedOn: "2026-12-01", htCents: 100_000 },
          { issuedOn: "2026-12-05", htCents: 63_300 },
          { issuedOn: "2026-11-30", htCents: 50_000 },
        ],
      },
      now,
    );
    expect(e.margin).toEqual({
      incomeCents: 366_667,
      expensesCents: 163_300,
      marginCents: 203_367,
    });
    expect(e.expensesCount).toBe(2);
  });
});
