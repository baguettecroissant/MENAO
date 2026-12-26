import { describe, expect, it } from "vitest";
import {
  type Catalogue,
  catalogueFamilies,
  catalogueParts,
  cataloguePricer,
  catalogueQuoteLine,
  catalogueShelves,
  DEFAULT_LIBRARY_SETTINGS,
  followedTrades,
  parseCatalogue,
  priceCatalogue,
  shelfWorks,
} from "../src";

// Lot F-378 : la bibliothèque MENAO est commune, les prix sont ceux de chaque artisan.

const catalogue: Catalogue = {
  trade: "electricien",
  pricesOn: "2026-12-25",
  supplies: [
    { code: "ele_prise", designation: "Prise 16 A", unit: "u", min: 400, max: 800 },
    { code: "ele_fil", designation: "Fil 2,5 mm²", unit: "ml", min: 60, max: 100 },
    { code: "ele_sans_prix", designation: "Article sans prix", unit: "u", min: null, max: null },
  ],
  works: [
    {
      code: "ele_o_prise",
      designation: "Création d'une prise 16 A",
      description: "Encastrée, raccordée au tableau.",
      unit: "u",
      vatRateBp: 1000,
      hoursMilli: 1500,
      family: "Prises",
      keywords: ["pc"],
      reference: "NF C 15-100",
      essential: true,
      parts: [
        [0, 1000],
        [1, 30_000],
      ],
    },
    {
      code: "ele_o_sans_prix",
      designation: "Ouvrage dont une fourniture n'a pas de prix",
      description: null,
      unit: "u",
      vatRateBp: 1000,
      hoursMilli: 1000,
      family: null,
      keywords: [],
      reference: null,
      essential: false,
      parts: [[2, 1000]],
    },
  ],
};
const settings = { ...DEFAULT_LIBRARY_SETTINGS, hourPriceCents: 5200, supplyCoefBp: 13_000 };

describe("priceCatalogue : le prix vient des réglages de l'artisan", () => {
  it("pose + fournitures au milieu de la fourchette × coefficient", () => {
    const [prise, sansPrix] = priceCatalogue(catalogue, settings);
    // Pose 1,5 h × 52 € = 78 €. Fournitures : 4 à 8 € + 30 × 0,60 à 1,00 €, × 1,30.
    expect(prise?.pricing.range).toEqual({ lowCents: 10_660, highCents: 12_740, midCents: 11_700 });
    expect(prise?.pricing.priceCents).toBe(11_700);
    expect(prise?.trade).toBe("electricien");
    // Une fourniture sans prix : pas de prix inventé.
    expect(sansPrix?.pricing.priceCents).toBeNull();
  });

  it("deux artisans, deux prix ; sans prix de l'heure, aucun prix", () => {
    const other = priceCatalogue(catalogue, { ...settings, hourPriceCents: 4000 });
    expect(other[0]?.pricing.priceCents).toBe(9900);
    expect(priceCatalogue(catalogue, DEFAULT_LIBRARY_SETTINGS)[0]?.pricing.priceCents).toBeNull();
  });

  it("les prix d'achat de l'artisan passent avant le relevé public", () => {
    const own = new Map([
      ["ele_prise", { priceCents: 500, wasteBp: 0 }],
      ["ele_fil", { priceCents: 50, wasteBp: 1000 }],
    ]);
    const [prise] = priceCatalogue(catalogue, settings, own);
    // 78 € + (5 € + 30 × 0,50 € + 10 % de perte) × 1,30.
    expect(prise?.pricing.priceCents).toBe(7800 + 650 + 2145);
    expect(prise?.pricing.computedPriceCents).toBe(prise?.pricing.priceCents);
  });
});

describe("cataloguePricer : un ouvrage chiffré à la demande", () => {
  it("donne le même prix que la liste entière, une seule fois calculé", () => {
    const price = cataloguePricer(catalogue, settings);
    expect(price("ele_o_prise")).toEqual(priceCatalogue(catalogue, settings)[0]);
    expect(price("ele_o_prise")).toBe(price("ele_o_prise"));
    expect(price("inconnu")).toBeNull();
  });
});

describe("catalogueShelves, shelfWorks, followedTrades : où chercher", () => {
  const labels = { essentials: "Les plus courants", other: "Autres ouvrages" };

  it("les plus courants d'abord, puis les familles du catalogue", () => {
    expect(catalogueShelves(catalogue, labels)).toEqual([
      { shelf: { trade: "electricien", family: null }, label: "Les plus courants", count: 1 },
      { shelf: { trade: "electricien", family: "Prises" }, label: "Prises", count: 1 },
      {
        shelf: { trade: "electricien", family: "Autres ouvrages" },
        label: "Autres ouvrages",
        count: 1,
      },
    ]);
    const plain = { ...catalogue, works: catalogue.works.slice(1) };
    expect(catalogueShelves(plain, labels).map((s) => s.label)).toEqual(["Autres ouvrages"]);
  });

  it("rend les ouvrages du rayon", () => {
    const codes = (family: string | null) =>
      shelfWorks(catalogue.works, { trade: "electricien", family }, labels.other).map(
        (w) => w.code,
      );
    expect(codes(null)).toEqual(["ele_o_prise"]);
    expect(codes("Prises")).toEqual(["ele_o_prise"]);
    expect(codes("Autres ouvrages")).toEqual(["ele_o_sans_prix"]);
  });

  it("les métiers suivis, puis les ouvrages de tous les métiers", () => {
    const trade = (code: string, mine: boolean) => ({ code, label: code, works: 1, mine });
    expect(
      followedTrades([trade("electricien", true), trade("macon", false), trade("peintre", true)]),
    ).toEqual(["electricien", "peintre", "commun"]);
  });
});

describe("catalogueParts : le détail, fourniture par fourniture", () => {
  it("quantité, prix retenu et prix vendu", () => {
    const own = new Map([["ele_prise", { priceCents: 500, wasteBp: 0 }]]);
    expect(catalogueParts(catalogue, "ele_o_prise", settings, own)).toEqual([
      {
        code: "ele_prise",
        designation: "Prise 16 A",
        unit: "u",
        quantityMilli: 1000,
        unitPriceCents: 500,
        own: true,
        saleCents: 650,
      },
      {
        code: "ele_fil",
        designation: "Fil 2,5 mm²",
        unit: "ml",
        quantityMilli: 30_000,
        unitPriceCents: 80,
        own: false,
        saleCents: 3120,
      },
    ]);
    expect(catalogueParts(catalogue, "inconnu", settings)).toEqual([]);
  });

  it("pose et fournitures redonnent le prix de l'ouvrage", () => {
    const [prise] = priceCatalogue(catalogue, settings);
    const supplies = catalogueParts(catalogue, "ele_o_prise", settings);
    const total = supplies.reduce((sum, p) => sum + (p.saleCents ?? 0), 7800);
    expect(total).toBe(prise?.pricing.priceCents);
  });
});

describe("catalogueFamilies, catalogueQuoteLine, parseCatalogue", () => {
  it("range par famille dans l'ordre du catalogue", () => {
    expect(
      catalogueFamilies(catalogue.works, "Divers").map((f) => [f.name, f.works.length]),
    ).toEqual([
      ["Prises", 1],
      ["Divers", 1],
    ]);
  });

  it("une ligne de devis au prix du jour, sans lien avec sa bibliothèque ; rien sans prix", () => {
    const [prise, sansPrix] = priceCatalogue(catalogue, settings);
    expect(prise && catalogueQuoteLine(prise)).toEqual({
      type: "autre",
      designation: "Création d'une prise 16 A",
      description: "Encastrée, raccordée au tableau.",
      unit: "u",
      unitPriceHtCents: 11_700,
      vatRateBp: 1000,
      unitCostCents: null,
      workId: null,
    });
    expect(sansPrix && catalogueQuoteLine(sansPrix)).toBeNull();
  });

  it("une réponse abîmée ne casse rien", () => {
    expect(parseCatalogue(null, "macon")).toEqual({
      trade: "macon",
      pricesOn: null,
      supplies: [],
      works: [],
    });
    const broken = { ...catalogue, works: [{ ...catalogue.works[0], parts: [[9, 1000]] }] };
    expect(parseCatalogue(broken, "electricien").works).toEqual([]);
    expect(parseCatalogue(catalogue, "electricien")).toEqual(catalogue);
  });
});
