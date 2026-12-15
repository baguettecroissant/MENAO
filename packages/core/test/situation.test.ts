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

// Lot 112 F2 (F-296) : situations avec avenants signés.
describe("situations avec avenants (lot 112 F2)", () => {
  const base = {
    lines: [at10(null, 10_000)],
    quoteVat: [{ rateBp: 1000, baseHtCents: 10_000, tvaCents: 1000 }],
    quoteTotalTtcCents: 11_000,
    depositsTtcCents: 0,
    previous: [],
  };
  const plusPart = (key: string, ht: number, deposit = 0, vatRateBp = 1000) => ({
    key,
    label: "Avenant n° 1",
    plusLines: [{ vatRateBp, totalHtCents: ht }],
    moinsLines: [],
    depositsTtcCents: deposit,
  });

  it("sans avenant : exactement le même résultat", () => {
    const progress = { "": 40 };
    const without = situationAmounts({ ...base, progress });
    const withEmpty = situationAmounts({ ...base, progress, amendments: [] });
    expect(withEmpty).toEqual(without);
    expect(without.amendments).toEqual([]);
    expect(without.moinsHtCents).toBe(0);
  });

  it("plus-values à l'avancement de leur partie, sans la remise du devis", () => {
    const r = situationAmounts({
      ...base,
      progress: { "": 50, "avenant:a": 50 },
      amendments: [plusPart("avenant:a", 2000)],
    });
    expect(r.vat).toEqual([{ rateBp: 1000, baseHtCents: 6000, tvaCents: 600 }]);
    expect(r.totalTtcCents).toBe(6600);
    expect(r.workHtCents).toBe(6000);
    expect(r.workPercent).toBe(50);
    expect(r.amendments).toEqual([
      {
        key: "avenant:a",
        label: "Avenant n° 1",
        plusHtCents: 2000,
        percent: 50,
        workHtCents: 1000,
        moinsHtCents: 0,
      },
    ]);
    expect(r.complete).toBe(false);
  });

  it("moins-values déduites en entier, sans curseur", () => {
    const r = situationAmounts({
      ...base,
      progress: { "": 50 },
      amendments: [
        {
          key: "avenant:b",
          label: "Avenant n° 2",
          plusLines: [],
          moinsLines: [{ vatRateBp: 1000, totalHtCents: 1000 }],
          depositsTtcCents: 0,
        },
      ],
    });
    expect(r.vat).toEqual([{ rateBp: 1000, baseHtCents: 4000, tvaCents: 400 }]);
    expect(r.moinsHtCents).toBe(1000);
    expect(r.workHtCents).toBe(4000);
    // Avenant sans plus-value : pas de partie à faire avancer, il ne bloque pas la fin.
    expect(situationAmounts({ ...base, progress: { "": 100 }, amendments: [] }).complete).toBe(
      true,
    );
    expect(
      situationAmounts({
        ...base,
        progress: { "": 100 },
        amendments: [
          {
            key: "avenant:b",
            label: "Avenant n° 2",
            plusLines: [],
            moinsLines: [{ vatRateBp: 1000, totalHtCents: 1000 }],
            depositsTtcCents: 0,
          },
        ],
      }).complete,
    ).toBe(true);
  });

  it("acompte de l'avenant repris au prorata de l'avancement de sa partie", () => {
    // 2 000 HT à 10 % = 2 200 TTC, acompte de 30 % = 660.
    const part = plusPart("avenant:a", 2000, 660);
    const half = situationAmounts({ ...base, progress: { "avenant:a": 50 }, amendments: [part] });
    expect(half.vat).toEqual([{ rateBp: 1000, baseHtCents: 700, tvaCents: 70 }]);
    const all = situationAmounts({ ...base, progress: { "avenant:a": 100 }, amendments: [part] });
    expect(all.totalTtcCents).toBe(2200 - 660);
    // L'acompte du devis ne touche pas la partie de l'avenant.
    const both = situationAmounts({
      ...base,
      depositsTtcCents: 3300,
      progress: { "": 100, "avenant:a": 100 },
      amendments: [part],
    });
    expect(both.totalTtcCents).toBe(11_000 - 3300 + 2200 - 660);
    expect(both.complete).toBe(true);
  });

  it("toutes les parties à 100 %, devis et avenants, pour être complète", () => {
    const r = situationAmounts({
      ...base,
      progress: { "": 100, "avenant:a": 60 },
      amendments: [plusPart("avenant:a", 2000)],
    });
    expect(r.complete).toBe(false);
  });

  it("un taux nouveau de l'avenant s'ajoute aux taux du devis", () => {
    const r = situationAmounts({
      ...base,
      progress: { "": 10, "avenant:a": 100 },
      amendments: [plusPart("avenant:a", 1000, 0, 2000)],
    });
    expect(r.vat).toEqual([
      { rateBp: 1000, baseHtCents: 1000, tvaCents: 100 },
      { rateBp: 2000, baseHtCents: 1000, tvaCents: 200 },
    ]);
  });

  it("la moins-value signée après une situation est déduite dans la suivante", () => {
    const first = situationAmounts({ ...base, progress: { "": 50 } });
    expect(first.totalTtcCents).toBe(5500);
    const second = situationAmounts({
      ...base,
      progress: { "": 80 },
      previous: first.vat,
      amendments: [
        {
          key: "avenant:b",
          label: "Avenant n° 1",
          plusLines: [{ vatRateBp: 1000, totalHtCents: 500 }],
          moinsLines: [{ vatRateBp: 1000, totalHtCents: 1000 }],
          depositsTtcCents: 0,
        },
      ],
    });
    // Cumul : 8 000 (devis) + 0 (plus à 0 %) − 1 000 = 7 000 ; déjà facturé 5 000.
    expect(second.vat).toEqual([{ rateBp: 1000, baseHtCents: 2000, tvaCents: 200 }]);
  });

  it("jamais négatif quand la moins-value dépasse les travaux faits", () => {
    const r = situationAmounts({
      ...base,
      progress: { "": 10 },
      amendments: [
        {
          key: "avenant:b",
          label: "Avenant n° 1",
          plusLines: [],
          moinsLines: [{ vatRateBp: 1000, totalHtCents: 3000 }],
          depositsTtcCents: 0,
        },
      ],
    });
    expect(r.vat).toEqual([]);
    expect(r.totalTtcCents).toBe(0);
    expect(r.workHtCents).toBe(0);
    expect(r.workPercent).toBe(0);
  });

  it("même résultat qu'en base (test pgTAP 235)", () => {
    const r = situationAmounts({
      lines: [{ section: null, totalHtCents: 333_333, vatRateBp: 2000 }],
      quoteVat: [{ rateBp: 2000, baseHtCents: 333_333, tvaCents: 66_667 }],
      quoteTotalTtcCents: 400_000,
      depositsTtcCents: 120_000,
      progress: { "": 60, "avenant:a1": 50 },
      previous: [],
      amendments: [plusPart("avenant:a1", 10_000, 3300)],
    });
    expect(r.vat).toEqual([
      { rateBp: 1000, baseHtCents: 3500, tvaCents: 350 },
      { rateBp: 2000, baseHtCents: 140_000, tvaCents: 28_000 },
    ]);
    expect(r.totalTtcCents).toBe(171_850);
    expect(r.workHtCents).toBe(205_000);
    expect(r.workPercent).toBe(59);
  });
});
