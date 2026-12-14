import { describe, expect, it } from "vitest";
import {
  discountHtCents,
  forgottenLines,
  formatPercentBp,
  moveItem,
  normalizeDesignation,
  parsePercentBp,
  quoteMargin,
  quoteSections,
  quoteTotals,
} from "../src";

// Lot 111 · A (F-284) : remise, options, parties. Les mêmes chiffres sont vérifiés en base
// (supabase/tests/database/226_devis_elite.test.sql).
const line = (qty: number, priceCents: number, vat = 1000, extra: object = {}) => ({
  quantityMilli: qty * 1000,
  unitPriceHtCents: priceCents,
  vatRateBp: vat,
  ...extra,
});

describe("quoteTotals : options et remise", () => {
  it("sans remise ni option : mêmes totaux qu'avant", () => {
    const t = quoteTotals([line(2, 10_000), line(1, 5_000, 2000)]);
    expect(t).toEqual({
      totalHtCents: 25_000,
      totalTvaCents: 3_000,
      totalTtcCents: 28_000,
      vat: [
        { rateBp: 1000, baseHtCents: 20_000, tvaCents: 2_000 },
        { rateBp: 2000, baseHtCents: 5_000, tvaCents: 1_000 },
      ],
      grossHtCents: 25_000,
      discountHtCents: 0,
    });
  });

  it("une option n'entre pas dans le total", () => {
    const t = quoteTotals([line(1, 10_000), line(6, 4_500, 1000, { isOption: true })]);
    expect(t.totalHtCents).toBe(10_000);
    expect(t.totalTtcCents).toBe(11_000);
  });

  it("remise en euros sur un seul taux (exemple de la maquette : 6 152 € − 152 €)", () => {
    const t = quoteTotals([line(1, 615_200)], { amountCents: 15_200 });
    expect(t.grossHtCents).toBe(615_200);
    expect(t.discountHtCents).toBe(15_200);
    expect(t.totalHtCents).toBe(600_000);
    expect(t.totalTvaCents).toBe(60_000);
    expect(t.totalTtcCents).toBe(660_000);
  });

  it("remise en pourcentage arrondie au centime le plus proche", () => {
    // 5 % de 333,33 € = 16,6665 € → 16,67 €
    const t = quoteTotals([line(1, 33_333)], { percentBp: 500 });
    expect(t.discountHtCents).toBe(1_667);
    expect(t.totalHtCents).toBe(31_666);
  });

  it("remise répartie au prorata des taux, le plus gros taux prend le reste", () => {
    // Bases : 10 % = 700,00 € ; 20 % = 300,00 € ; 5,5 % = 0,01 € (total 1 000,01 €). Remise 100,00 €.
    const t = quoteTotals([line(1, 70_000), line(1, 30_000, 2000), line(1, 1, 550)], {
      amountCents: 10_000,
    });
    // 20 % : 10 000 × 30 000 / 100 001 = 2 999,97 → 3 000 ; 5,5 % : 0,0099… → 0 ; 10 % : 7 000.
    expect(t.vat).toEqual([
      { rateBp: 550, baseHtCents: 1, tvaCents: 0 },
      { rateBp: 1000, baseHtCents: 63_000, tvaCents: 6_300 },
      { rateBp: 2000, baseHtCents: 27_000, tvaCents: 5_400 },
    ]);
    expect(t.totalHtCents).toBe(90_001);
    expect(t.discountHtCents).toBe(10_000);
  });

  it("à bases égales, le taux le plus bas prend le reste", () => {
    const t = quoteTotals([line(1, 101), line(1, 101, 2000)], { amountCents: 101 });
    // 20 % : 101 × 101 / 202 = 50,5 → 51 ; 10 % : 101 − 51 = 50.
    expect(t.vat.map((v) => v.baseHtCents)).toEqual([51, 50]);
  });

  it("la remise ne dépasse jamais le total", () => {
    expect(quoteTotals([line(1, 5_000)], { amountCents: 9_999_999 }).totalHtCents).toBe(0);
    expect(quoteTotals([line(1, 5_000)], { percentBp: 10_000 }).totalTtcCents).toBe(0);
    expect(discountHtCents(0, { amountCents: 100 })).toBe(0);
  });

  it("aucune remise si le devis n'a que des options", () => {
    const t = quoteTotals([line(1, 5_000, 1000, { isOption: true })], { amountCents: 100 });
    expect(t).toMatchObject({ totalHtCents: 0, discountHtCents: 0, vat: [] });
  });
});

describe("quoteSections", () => {
  it("regroupe les lignes qui se suivent et calcule les sous-totaux hors options", () => {
    const s = quoteSections([
      line(1, 12_000, 1000, { section: "Préparation" }),
      line(32, 1_400, 1000, { section: "Préparation" }),
      line(18, 5_200, 1000, { section: "Cloisons" }),
      line(6, 4_500, 1000, { section: "Cloisons", isOption: true }),
      line(1, 15_000, 1000, { section: null }),
    ]);
    expect(s).toEqual([
      { title: "Préparation", indexes: [0, 1], subtotalHtCents: 56_800 },
      { title: "Cloisons", indexes: [2, 3], subtotalHtCents: 93_600 },
      { title: null, indexes: [4], subtotalHtCents: 15_000 },
    ]);
  });

  it("une partie qui revient plus loin forme une nouvelle partie", () => {
    const s = quoteSections([
      line(1, 100, 1000, { section: "A" }),
      line(1, 100, 1000, { section: "B" }),
      line(1, 100, 1000, { section: " A " }),
    ]);
    expect(s.map((x) => x.title)).toEqual(["A", "B", "A"]);
  });
});

describe("saisie de la remise", () => {
  it("lit un pourcentage", () => {
    expect(parsePercentBp("5")).toBe(500);
    expect(parsePercentBp("5,5 %")).toBe(550);
    expect(parsePercentBp("12.25")).toBe(1225);
    expect(parsePercentBp("100")).toBe(10_000);
    expect(parsePercentBp("0")).toBeNull();
    expect(parsePercentBp("101")).toBeNull();
    expect(parsePercentBp("5,555")).toBeNull();
    expect(parsePercentBp("abc")).toBeNull();
  });
  it("écrit un pourcentage", () => {
    expect(formatPercentBp(500)).toBe("5");
    expect(formatPercentBp(550)).toBe("5,5");
    expect(formatPercentBp(1225)).toBe("12,25");
  });
});

describe("moveItem", () => {
  it("déplace une ligne et garde les autres dans l'ordre", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(moveItem(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
});

describe("forgottenLines", () => {
  const q = (sentOn: string, ...designations: string[]) => ({
    sentOn,
    lines: designations.map((designation) => ({ designation, price: sentOn })),
  });
  const current = [{ designation: "Faux plafond BA13" }, { designation: "Bandes et enduit" }];

  it("propose une ligne présente dans la moitié au moins des devis semblables", () => {
    const out = forgottenLines(current, [
      q("2026-10-01", "Faux plafond BA13", "Bandes et enduit", "Trappe de visite"),
      q("2026-11-01", "faux plafond ba13", "Bandes et enduit !", "Trappe de visite", "Échafaudage"),
      q("2026-12-01", "Faux plafond BA13", "Bandes et enduit", "Nettoyage"),
      q("2026-12-05", "Pompe à chaleur", "Trappe de visite"),
    ]);
    expect(out.map((f) => [f.line.designation, f.count, f.of])).toEqual([
      ["Trappe de visite", 2, 3],
    ]);
    // Le libellé et le prix viennent du devis semblable le plus récent.
    expect(out[0]?.line.price).toBe("2026-11-01");
  });

  it("ne propose rien sans assez de devis semblables", () => {
    expect(
      forgottenLines(current, [q("2026-10-01", "Faux plafond BA13", "Bandes et enduit", "Trappe")]),
    ).toEqual([]);
    expect(forgottenLines([{ designation: "Seule ligne" }], [])).toEqual([]);
  });

  it("normalise les désignations", () => {
    expect(normalizeDesignation("  Dépose de l'ancien plafond ! ")).toBe(
      "depose de l ancien plafond",
    );
  });
});

describe("marge avec options et remise (lot 111)", () => {
  it("options hors marge, remise répartie sur les lignes chiffrées", () => {
    const lines = [
      { totalHtCents: 60_000, costCents: 30_000 },
      { totalHtCents: 40_000, costCents: null },
      { totalHtCents: 27_000, costCents: 10_000, isOption: true },
    ];
    expect(quoteMargin(lines)).toMatchObject({ marginCents: 30_000, counted: 1, lines: 2 });
    // 10 000 de remise sur 100 000 : 6 000 pour la ligne chiffrée.
    expect(quoteMargin(lines, 10_000)).toMatchObject({ marginCents: 24_000 });
  });
});
