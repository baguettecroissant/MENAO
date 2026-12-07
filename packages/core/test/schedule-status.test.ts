import { describe, expect, it } from "vitest";
import { scheduleStatus } from "../src";

describe("échéancier avec l'état des tranches (lot 101)", () => {
  const schedule = [
    { percent: 30, trigger: "signature", amount_cents: 366960 },
    { percent: 30, trigger: "demarrage", amount_cents: 366960 },
    { percent: 40, trigger: "reception", amount_cents: 489280 },
  ];
  it("marque reçues les tranches payées, d'après le type de paiement", () => {
    const tranches = scheduleStatus(schedule, [
      { kind: "acompte", status: "paye", paidAt: "2026-11-28T10:00:00Z" },
      { kind: "demarrage", status: "paye", paidAt: "2026-12-04T10:00:00Z" },
      { kind: "solde", status: "en_attente", paidAt: null },
    ]);
    expect(tranches.map((t) => [t.trigger, t.percent, t.amountCents, t.paidAt])).toEqual([
      ["signature", 30, 366960, "2026-11-28T10:00:00Z"],
      ["demarrage", 30, 366960, "2026-12-04T10:00:00Z"],
      ["reception", 40, 489280, null],
    ]);
  });
  it("ignore un moment inconnu et garde un devis sans acompte", () => {
    expect(
      scheduleStatus(
        [{ trigger: "autre" }, { percent: 100, trigger: "reception", amount_cents: 5 }],
        [],
      ),
    ).toEqual([{ trigger: "reception", percent: 100, amountCents: 5, paidAt: null }]);
  });
});
