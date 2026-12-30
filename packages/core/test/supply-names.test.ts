import { describe, expect, it } from "vitest";
import { paidPrices } from "../src/paid-prices";
import type { SupplierLine } from "../src/supplier-prices";
import { supplyLikeness, supplyName } from "../src/supply-names";

const like = (a: string, b: string) => supplyLikeness(supplyName(a), supplyName(b));

describe("supplyLikeness", () => {
  it.each([
    ["Receveur extra-plat en résine 120 × 90 cm", "RECEVEUR EXTRA PLAT RESINE 120X90"],
    ["Receveur extra-plat en résine 120 × 90 cm", "Recev. extra plat résine blanc 120x90"],
    ["Mitigeur de lavabo NF avec vidage et flexibles", "Mitigeur lavabo NF avec vidage"],
    ["Meuble 80 cm à deux tiroirs avec plan-vasque", "MEUBLE 2 TIROIRS PLAN VASQUE 80CM"],
    ["Bonde de douche extra-plate 90 mm à grand débit", "Bonde douche extra-plate 90mm"],
    ["Tube cuivre écroui 16 × 1 mm", "Tube cuivre écroui 16x1"],
    ["Disjoncteur différentiel 30 mA 40 A type A", "Disjoncteurs différentiels type A 30 mA 40 A"],
  ])("reconnaît « %s » dans « %s »", (a, b) => {
    expect(like(a, b)).toBeGreaterThan(0);
    expect(like(b, a)).toBe(like(a, b));
  });

  it.each([
    ["Receveur extra-plat en résine 120 × 90 cm", "Receveur extra-plat en résine 120 × 80 cm"],
    ["Receveur extra-plat résine blanc 120 × 90", "Receveur extra-plat résine noir 120 × 90"],
    ["Tube multicouche 16 × 2", "Tube cuivre 16 × 2"],
    ["Robinet d'arrêt équerre 1/2", "Robinet d'arrêt droit 1/2"],
    ["Raccord laiton mâle 15 × 21", "Raccord laiton femelle 15 × 21"],
    ["Ballon de 200 litres", "Ballon de baudruche"],
    ["Mitigeur de lavabo", "Mitigeur thermostatique de douche"],
    ["Peinture mate blanche 10 l", "Peinture mate blanche 10 kg"],
    ["Colle à carrelage", "Croisillons à carrelage"],
    ["", ""],
  ])("ne confond pas « %s » et « %s »", (a, b) => {
    expect(like(a, b)).toBe(0);
  });
});

describe("paidPrices", () => {
  const line = (over: Partial<SupplierLine>): SupplierLine => ({
    designation: "RECEVEUR EXTRA PLAT RESINE 120X90",
    reference: null,
    unit: "u",
    quantityMilli: 1000,
    unitPriceCents: 21_150,
    supplier: "Point P",
    on: "2026-11-02",
    ...over,
  });
  const asked = {
    designation: "Receveur extra-plat en résine 120 × 90 cm",
    reference: null,
    unit: "u",
    cents: 22_450,
  };

  it("retrouve un article sous un autre nom, et le dit", () => {
    expect(paidPrices([line({})])(asked)).toEqual([
      {
        supplier: "Point P",
        cents: 21_150,
        on: "2026-11-02",
        near: "RECEVEUR EXTRA PLAT RESINE 120X90",
      },
    ]);
  });

  it("préfère le nom exact chez un même fournisseur et range par prix", () => {
    const prices = paidPrices([
      line({}),
      line({ designation: asked.designation, unitPriceCents: 21_900, on: "2026-10-01" }),
      line({ supplier: "Gedimat", unitPriceCents: 20_500 }),
    ])(asked);
    expect(prices.map((p) => [p.supplier, p.cents, !!p.near])).toEqual([
      ["Gedimat", 20_500, true],
      ["Point P", 21_900, false],
    ]);
  });

  it("écarte un prix sans rapport ou une autre unité", () => {
    expect(paidPrices([line({ unitPriceCents: 3_000 })])(asked)).toEqual([]);
    expect(paidPrices([line({ unit: "m2" })])(asked)).toEqual([]);
  });
});
