import { describe, expect, it } from "vitest";
import { remainingTranches, scheduleStatus, trancheDue } from "../src";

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

describe("remainingTranches (F-262)", () => {
  const tranches = [
    { trigger: "signature" as const, percent: 30, amountCents: 116437, paidAt: "2026-12-08" },
    { trigger: "demarrage" as const, percent: 40, amountCents: 155249, paidAt: null },
    { trigger: "reception" as const, percent: 30, amountCents: 116438, paidAt: null },
  ];

  it("acompte payé : démarrage et solde, chacun avec son montant", () => {
    expect(remainingTranches(tranches, 388124, 116437)).toEqual([
      { trigger: "demarrage", amountCents: 155249 },
      { trigger: "reception", amountCents: 116438 },
    ]);
  });

  it("le solde prend le reste exact (total − déjà payé)", () => {
    const paid = tranches.map((t) =>
      t.trigger === "demarrage" ? { ...t, paidAt: "2027-01-11" } : t,
    );
    expect(remainingTranches(paid, 388124, 116437 + 155249)).toEqual([
      { trigger: "reception", amountCents: 116438 },
    ]);
  });

  it("tout payé ou sans échéancier : rien", () => {
    expect(
      remainingTranches(
        tranches.map((t) => ({ ...t, paidAt: "x" })),
        388124,
        388124,
      ),
    ).toEqual([]);
    expect(remainingTranches([], 388124, 0)).toEqual([]);
  });
});

describe("tranche à encaisser selon l'étape (F-268)", () => {
  it("le démarrage est dû dès les travaux commencés, jusqu'à la réception", () => {
    expect(trancheDue("demarrage", "planifie")).toBe(false);
    expect(trancheDue("demarrage", "en_cours")).toBe(true);
    expect(trancheDue("demarrage", "reserves_a_lever")).toBe(true);
    expect(trancheDue("demarrage", "receptionne")).toBe(false);
  });
  it("l'acompte à la signature, le solde à la réception", () => {
    expect(trancheDue("signature", "devis_signe")).toBe(true);
    expect(trancheDue("signature", "en_cours")).toBe(false);
    expect(trancheDue("reception", "receptionne")).toBe(true);
    expect(trancheDue("reception", "travaux_termines")).toBe(false);
  });
});
