import { describe, expect, it } from "vitest";
import {
  balanceDeductionsCents,
  quoteTotals,
  situationAmounts,
  situationGroups,
  type SituationLine,
} from "../src";

const at10 = (section: string | null, totalHtCents: number): SituationLine => ({
  section,
  totalHtCents,
  vatRateBp: 1000,
});

// Maquette du lot 111 : doublage de 6 appartements, quatre parties à 10 %.
const lines = [
  at10("Cloisons", 9600),
  at10("Doublage", 7200),
  at10("Faux plafonds", 3600),
  at10("Finitions", 1680),
  { ...at10("Finitions", 900), isOption: true },
];
const quoteVat = [{ rateBp: 1000, baseHtCents: 22_080, tvaCents: 2_208 }];

describe("situations (lot 111 C2b)", () => {
  it("parties dans l'ordre du devis, options exclues", () => {
    expect(situationGroups(lines)).toEqual([
      { key: "Cloisons", title: "Cloisons", htCents: 9600 },
      { key: "Doublage", title: "Doublage", htCents: 7200 },
      { key: "Faux plafonds", title: "Faux plafonds", htCents: 3600 },
      { key: "Finitions", title: "Finitions", htCents: 1680 },
    ]);
    expect(situationGroups([at10(null, 500), at10("  ", 200)])).toEqual([
      { key: "", title: null, htCents: 700 },
    ]);
  });

  it("situations cumulées : la deuxième ne facture que la différence", () => {
    const first = situationAmounts({
      lines,
      quoteVat,
      quoteTotalTtcCents: 24_288,
      depositsTtcCents: 0,
      progress: { Cloisons: 50, Doublage: 25 },
      previous: [],
    });
    expect(first).toMatchObject({
      vat: [{ rateBp: 1000, baseHtCents: 6600, tvaCents: 660 }],
      totalTtcCents: 7260,
      workHtCents: 6600,
      workPercent: 29,
      complete: false,
    });
    const second = situationAmounts({
      lines,
      quoteVat,
      quoteTotalTtcCents: 24_288,
      depositsTtcCents: 0,
      progress: { Cloisons: 100, Doublage: 75, "Faux plafonds": 40 },
      previous: first.vat,
    });
    expect(second.vat).toEqual([{ rateBp: 1000, baseHtCents: 9840, tvaCents: 984 }]);
    expect(second.workHtCents).toBe(16_440);
  });

  it("acomptes repris au prorata de l'avancement", () => {
    const input = {
      lines: [at10(null, 10_000)],
      quoteVat: [{ rateBp: 1000, baseHtCents: 10_000, tvaCents: 1000 }],
      quoteTotalTtcCents: 11_000,
      depositsTtcCents: 3300,
      previous: [],
    };
    expect(situationAmounts({ ...input, progress: { "": 50 } }).totalTtcCents).toBe(3850);
    const all = situationAmounts({ ...input, progress: { "": 100 } });
    expect(all.totalTtcCents).toBe(7700);
    expect(all.complete).toBe(true);
  });

  it("remise répartie entre les taux, comme le devis", () => {
    const two: SituationLine[] = [
      at10("Cuisine", 10_000),
      { section: "Électricité", totalHtCents: 5000, vatRateBp: 2000 },
    ];
    const totals = quoteTotals(
      [
        { quantityMilli: 1000, unitPriceHtCents: 10_000, vatRateBp: 1000 },
        { quantityMilli: 1000, unitPriceHtCents: 5000, vatRateBp: 2000 },
      ],
      { amountCents: 1500 },
    );
    const r = situationAmounts({
      lines: two,
      quoteVat: totals.vat,
      quoteTotalTtcCents: totals.totalTtcCents,
      depositsTtcCents: 0,
      progress: { Cuisine: 100, Électricité: 50 },
      previous: [],
    });
    expect(r.vat).toEqual([
      { rateBp: 1000, baseHtCents: 9000, tvaCents: 900 },
      { rateBp: 2000, baseHtCents: 2250, tvaCents: 450 },
    ]);
    expect(r.complete).toBe(false);
  });

  it("jamais négatif, avancement borné à 0-100 %", () => {
    const r = situationAmounts({
      lines: [at10(null, 10_000)],
      quoteVat: [{ rateBp: 1000, baseHtCents: 10_000, tvaCents: 1000 }],
      quoteTotalTtcCents: 11_000,
      depositsTtcCents: 0,
      progress: { "": 140 },
      previous: [{ rateBp: 1000, baseHtCents: 12_000, tvaCents: 1200 }],
    });
    expect(r.vat).toEqual([]);
    expect(r.totalTtcCents).toBe(0);
    expect(r.workPercent).toBe(100);
  });
});

describe("reste au solde (balanceDeductionsCents)", () => {
  it("déduit les situations et les avoirs, pas l'avoir qui annule une situation", () => {
    expect(
      balanceDeductionsCents([
        { id: "a", kind: "acompte", totalTtcCents: 728_640, creditedInvoiceId: null },
        { id: "s1", kind: "situation", totalTtcCents: 508_200, creditedInvoiceId: null },
        { id: "s2", kind: "situation", totalTtcCents: 757_680, creditedInvoiceId: null },
        { id: "v1", kind: "avoir", totalTtcCents: 11_000, creditedInvoiceId: "s2" },
        { id: "v2", kind: "avoir", totalTtcCents: 5_000, creditedInvoiceId: "a" },
      ]),
    ).toBe(508_200 + 757_680 + 5_000);
  });
});
