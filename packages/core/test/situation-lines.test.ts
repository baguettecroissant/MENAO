import { describe, expect, it } from "vitest";
import {
  quoteTotals,
  retentionWorkTtcCents,
  situationAmounts,
  situationByLine,
  situationCatchUp,
  situationDoneHtCents,
  situationLineKey,
  situationLinePercent,
  situationPartPercent,
  situationProgressByLine,
  type SituationLine,
} from "../src";

const line = (
  position: number,
  section: string | null,
  totalHtCents: number,
  vatRateBp = 2000,
): SituationLine => ({ position, section, totalHtCents, vatRateBp });

// Deux lots tirés d'un DPGF, avec des montants qui ne tombent pas ronds.
const lines = [
  line(1, "LOT 04 CLOISONS", 333_333),
  line(2, "LOT 04 CLOISONS", 111_117),
  line(3, "LOT 06 SOLS", 77_777),
  { ...line(4, "LOT 06 SOLS", 50_000), isOption: true },
  line(5, "LOT 06 SOLS", 0),
];
const totals = quoteTotals(
  lines.map((l) => ({
    quantityMilli: 1000,
    unitPriceHtCents: l.totalHtCents,
    vatRateBp: l.vatRateBp,
    isOption: l.isOption ?? false,
  })),
);
const market = {
  lines,
  quoteVat: totals.vat,
  quoteTotalTtcCents: totals.totalTtcCents,
  depositsTtcCents: 0,
  previous: [],
};

describe("situations poste par poste (F-416)", () => {
  it("un poste prend son avancement, sinon celui de sa partie", () => {
    const progress = { "LOT 04 CLOISONS": 40, [situationLineKey(2)]: 90 };
    expect(situationByLine(progress)).toBe(true);
    expect(situationByLine({ "LOT 04 CLOISONS": 40 })).toBe(false);
    expect(lines.map((l) => situationLinePercent(l, progress))).toEqual([40, 90, 0, 0, 0]);
  });

  it("la partie affiche la moyenne pondérée, jamais 100 % avant la fin", () => {
    const at = (a: number, b: number) =>
      situationPartPercent("LOT 04 CLOISONS", lines, {
        [situationLineKey(1)]: a,
        [situationLineKey(2)]: b,
      });
    expect(at(100, 0)).toBe(74);
    expect(at(100, 99)).toBe(99);
    expect(at(100, 100)).toBe(100);
    expect(situationPartPercent("LOT 99", lines, {})).toBe(0);
  });

  it("le total est exactement la somme des postes affichés", () => {
    const progress = {
      [situationLineKey(1)]: 33,
      [situationLineKey(2)]: 67,
      [situationLineKey(3)]: 1,
    };
    const made = lines
      .filter((l) => !l.isOption)
      .reduce(
        (s, l) => s + situationDoneHtCents(l.totalHtCents, situationLinePercent(l, progress)),
        0,
      );
    expect(made).toBe(110_000 + 74_448 + 778);
    const amounts = situationAmounts({ ...market, progress });
    expect(amounts.totalHtCents).toBe(made);
    expect(amounts.workHtCents).toBe(made);
    expect(amounts.complete).toBe(false);
  });

  it("deux situations se suivent sans perdre un centime", () => {
    const first = {
      [situationLineKey(1)]: 33,
      [situationLineKey(2)]: 67,
      [situationLineKey(3)]: 1,
    };
    const one = situationAmounts({ ...market, progress: first });
    const next = { ...first, [situationLineKey(1)]: 71, [situationLineKey(3)]: 50 };
    const two = situationAmounts({ ...market, progress: next, previous: one.vat });
    const cumulative = situationAmounts({ ...market, progress: next });
    expect(one.totalHtCents + two.totalHtCents).toBe(cumulative.totalHtCents);
    expect(one.totalTvaCents + two.totalTvaCents).toBe(cumulative.totalTvaCents);
  });

  it("tout à 100 % : le dernier pourcentage revient au solde", () => {
    const all = situationProgressByLine(lines, { "LOT 04 CLOISONS": 100, "LOT 06 SOLS": 100 });
    // Ni l'option ni le poste à 0 € n'attendent un avancement.
    expect(Object.keys(all)).toEqual(["ligne:1", "ligne:2", "ligne:3"]);
    expect(situationAmounts({ ...market, progress: all }).complete).toBe(true);
    expect(
      situationAmounts({ ...market, progress: { ...all, [situationLineKey(3)]: 99 } }).complete,
    ).toBe(false);
  });

  it("passer d'un avancement par partie aux postes ne change pas l'avancement", () => {
    const parts = { "LOT 04 CLOISONS": 40, "LOT 06 SOLS": 10, "avenant:a1": 25 };
    const byLine = situationProgressByLine(lines, parts);
    expect(byLine).toEqual({ "avenant:a1": 25, "ligne:1": 40, "ligne:2": 40, "ligne:3": 10 });
    // Déjà poste par poste : rien ne bouge.
    expect(situationProgressByLine(lines, byLine)).toEqual(byLine);
    const before = situationAmounts({ ...market, progress: parts }).totalHtCents;
    const after = situationAmounts({ ...market, progress: byLine }).totalHtCents;
    expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
  });

  it("partie avancée d'un bloc : les postes en retard la rattrapent, aucun ne recule", () => {
    // Situation n° 1 du test pgTAP 280 ; l'application n'envoie que des parties.
    const previous = {
      "LOT 04 CLOISONS": 41,
      "LOT 06 SOLS": 1,
      "ligne:1": 33,
      "ligne:2": 67,
      "ligne:3": 1,
    };
    const parts = { "LOT 04 CLOISONS": 50, "LOT 06 SOLS": 1, "avenant:a1": 10 };
    expect(situationCatchUp(lines, previous, parts)).toEqual({
      "avenant:a1": 10,
      "ligne:1": 50,
      "ligne:2": 67,
      "ligne:3": 1,
    });
    // Chantier suivi partie par partie : rien ne change.
    expect(situationCatchUp(lines, { "LOT 04 CLOISONS": 41 }, parts)).toEqual(parts);
  });

  it("remise et acompte repris au prorata, retenue sur les mêmes travaux", () => {
    const discounted = {
      ...market,
      quoteVat: [{ rateBp: 2000, baseHtCents: 470_004, tvaCents: 94_001 }],
      quoteTotalTtcCents: 564_005,
      depositsTtcCents: 169_202,
    };
    const progress = { [situationLineKey(1)]: 50, [situationLineKey(2)]: 0 };
    // 166 667 faits (arrondi du poste) × 470 004 ÷ 522 227 × (TTC − acompte) ÷ TTC.
    expect(situationAmounts({ ...discounted, progress }).totalHtCents).toBe(105_000);
    expect(
      retentionWorkTtcCents({
        lines,
        quoteVat: discounted.quoteVat,
        quoteTotalTtcCents: discounted.quoteTotalTtcCents,
        progress,
      }),
    ).toBe(150_000 + 30_000);
  });
});
