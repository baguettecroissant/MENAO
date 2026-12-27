import { describe, expect, expectTypeOf, it } from "vitest";
import type { QuoteUnit } from "../src/quote";
import {
  type DpgfCell,
  type DpgfUnit,
  dpgfReadingJsonSchema,
  dpgfUnit,
  findDpgfHeader,
  normalizeDpgfReading,
  parseDpgfGrid,
  parseQuantityMilli,
  type PriceHistoryLine,
  rankTenderPrices,
  mergeDpgfSheets,
  splitSheetRow,
  MAX_TENDER_LINES,
} from "../src/dpgf";
import { tenderGaps, tenderQuoteLines, tenderTotals } from "../src/dpgf-totals";

/** Ligne de l'entreprise la plus proche d'un poste. */
const closest = (
  post: { designation: string; unit: DpgfUnit | null },
  history: readonly PriceHistoryLine[],
) => rankTenderPrices(post, history, 1)[0];

// DPGF fictif, tel qu'un architecte le remplit : titre, lots, postes, sous-totaux, totaux.
const GRID: DpgfCell[][] = [
  ["Atelier Morel Architecture", null, null, null, null, null],
  ["DPGF — Maison individuelle, Mougins", null, null, null, null, null],
  [null, null, null, null, null, null],
  ["N°", "Désignation des ouvrages", "U.", "Qté", "P.U. HT", "Montant HT"],
  ["LOT 05", "CARRELAGE, FAÏENCE", null, null, null, null],
  ["5.1", "Ragréage du sol, RDC", "m²", 86, null, null],
  ["5.2", "Carrelage sol grès cérame 60 x 60, RDC", "m2", "62,0", null, null],
  ["5.3", "Plinthes assorties", "ml", 58, null, null],
  ["5.6", "Seuils et barres de transition", "U", 4, null, null],
  [null, "Sous-total lot 05", null, null, null, null],
  ["LOT 06", "PEINTURE", null, null, null, null],
  ["6.1", "Peinture des plafonds, 2 couches", "m²", null, null, null],
  ["6.2", "Installation de chantier", "Ens", 1, null, null],
  [null, null, null, null, null, null],
  [null, "TOTAL HT", null, null, null, null],
  [null, "TVA 20 %", null, null, null, null],
  [null, "TOTAL TTC", null, null, null, null],
];

describe("unités et quantités du DPGF", () => {
  it("garde les mêmes unités que les devis", () => {
    expectTypeOf<DpgfUnit>().toEqualTypeOf<QuoteUnit>();
  });

  it("reconnaît les unités usuelles des architectes", () => {
    expect(dpgfUnit("m²")).toBe("m2");
    expect(dpgfUnit("M2")).toBe("m2");
    expect(dpgfUnit("m.l.")).toBe("ml");
    expect(dpgfUnit("ML")).toBe("ml");
    expect(dpgfUnit("U")).toBe("u");
    expect(dpgfUnit("unité")).toBe("u");
    expect(dpgfUnit("Ens")).toBe("forfait");
    expect(dpgfUnit("Fft")).toBe("forfait");
    expect(dpgfUnit("m³")).toBe("m3");
    expect(dpgfUnit("j")).toBe("jour");
    expect(dpgfUnit("F")).toBe("forfait");
    expect(dpgfUnit("palette")).toBeNull();
    expect(dpgfUnit(null)).toBeNull();
  });

  it("lit les quantités en nombre ou en texte à la française", () => {
    expect(parseQuantityMilli(62)).toBe(62_000);
    expect(parseQuantityMilli("62,5")).toBe(62_500);
    expect(parseQuantityMilli("1 250,25")).toBe(1_250_250);
    expect(parseQuantityMilli("12.75")).toBe(12_750);
    expect(parseQuantityMilli("")).toBeNull();
    expect(parseQuantityMilli("pm")).toBeNull();
    expect(parseQuantityMilli(-3)).toBeNull();
  });
});

describe("lecture du DPGF", () => {
  it("trouve la ligne d'en-tête et ses colonnes", () => {
    expect(findDpgfHeader(GRID)).toEqual({
      row: 3,
      columns: { code: 0, designation: 1, unit: 2, quantity: 3, unitPrice: 4, total: 5 },
    });
  });

  it("une ligne pour mémoire n'attend pas de prix", () => {
    const rows = parseDpgfGrid([
      ["Désignation", "U", "Qté", "PU HT"],
      ["Installation de chantier (lot 01)", "PM", null, null],
      ["Seuils", "ml", "Inclus", null],
      ["Nettoyage de fin de chantier", "F", 1, null],
      ["Variante carrelage 90 x 90", "m²", null, null],
    ])?.rows;
    expect(rows?.map((r) => [r.kind, r.unit])).toEqual([
      ["titre", null],
      ["titre", null],
      ["poste", "forfait"],
      ["poste", "m2"],
    ]);
  });

  it("refuse un tableau sans colonne désignation", () => {
    expect(
      findDpgfHeader([
        ["Nom", "Prénom"],
        ["A", "B"],
      ]),
    ).toBeNull();
    expect(parseDpgfGrid([["Nom", "Prénom"]])).toBeNull();
  });

  it("range les lignes en titres et postes, par lot, sans les totaux", () => {
    const parsed = parseDpgfGrid(GRID);
    expect(parsed).not.toBeNull();
    const rows = parsed?.rows ?? [];
    expect(rows.map((r) => [r.kind, r.code, r.lot])).toEqual([
      ["titre", "LOT 05", "LOT 05 CARRELAGE, FAÏENCE"],
      ["poste", "5.1", "LOT 05 CARRELAGE, FAÏENCE"],
      ["poste", "5.2", "LOT 05 CARRELAGE, FAÏENCE"],
      ["poste", "5.3", "LOT 05 CARRELAGE, FAÏENCE"],
      ["poste", "5.6", "LOT 05 CARRELAGE, FAÏENCE"],
      ["titre", "LOT 06", "LOT 06 PEINTURE"],
      ["poste", "6.1", "LOT 06 PEINTURE"],
      ["poste", "6.2", "LOT 06 PEINTURE"],
    ]);
    expect(rows[2]).toMatchObject({
      sheetRow: 7,
      designation: "Carrelage sol grès cérame 60 x 60, RDC",
      unitLabel: "m2",
      unit: "m2",
      quantityMilli: 62_000,
    });
    // Quantité laissée à l'entreprise : poste sans quantité.
    expect(rows[6]).toMatchObject({ kind: "poste", quantityMilli: null, unit: "m2" });
    expect(parsed?.columns.unitPrice).toBe(4);
  });

  it("signale l'absence de colonne de prix", () => {
    const grid: DpgfCell[][] = [
      ["Désignation", "Unité", "Quantité"],
      ["Carrelage", "m2", 10],
    ];
    const parsed = parseDpgfGrid(grid);
    expect(parsed?.warnings).toContain("sans_colonne_prix");
    expect(parsed?.rows).toHaveLength(1);
  });
});

describe("prix repris des anciens devis", () => {
  const history = [
    {
      designation: "Pose carrelage grès cérame 60x60",
      unit: "m2" as const,
      unitPriceHtCents: 7400,
      usedOn: "2026-09-12",
    },
    {
      designation: "Plinthes carrelage",
      unit: "ml" as const,
      unitPriceHtCents: 1450,
      usedOn: "2026-08-01",
    },
    {
      designation: "Plinthes bois",
      unit: "ml" as const,
      unitPriceHtCents: 900,
      usedOn: "2026-10-01",
    },
    {
      designation: "Ragréage autolissant",
      unit: "m2" as const,
      unitPriceHtCents: 1800,
      usedOn: "2026-07-01",
    },
  ];

  it("propose le prix d'une ligne proche, de même unité", () => {
    expect(
      closest({ designation: "Carrelage sol grès cérame 60 x 60, RDC", unit: "m2" }, history),
    ).toMatchObject({ unitPriceHtCents: 7400, reference: "Pose carrelage grès cérame 60x60" });
    expect(closest({ designation: "Ragréage du sol, RDC", unit: "m2" }, history)).toMatchObject({
      unitPriceHtCents: 1800,
    });
  });

  it("n'utilise pas une ligne d'une autre unité, ni une ressemblance trop faible", () => {
    expect(closest({ designation: "Ragréage du sol", unit: "ml" }, history)).toBeUndefined();
    expect(closest({ designation: "Peinture des plafonds", unit: "m2" }, history)).toBeUndefined();
  });

  it("à ressemblance égale, prend le prix le plus récent", () => {
    expect(closest({ designation: "Plinthes", unit: "ml" }, history)).toMatchObject({
      unitPriceHtCents: 900,
    });
  });

  it("à ressemblance égale, la bibliothèque passe devant les anciens devis (ADR 0294)", () => {
    const withLibrary = [
      ...history,
      {
        designation: "Plinthes carrelage",
        unit: "ml" as const,
        unitPriceHtCents: 1500,
        usedOn: "2026-01-01",
        source: "bibliotheque" as const,
      },
    ];
    expect(closest({ designation: "Plinthes", unit: "ml" }, withLibrary)).toEqual({
      unitPriceHtCents: 1500,
      reference: "Plinthes carrelage",
      usedOn: "2026-01-01",
      source: "bibliotheque",
      unit: "ml",
    });
    expect(closest({ designation: "Plinthes", unit: "ml" }, history)?.source).toBe("devis");
  });
});

describe("lignes ressemblantes de l'entreprise, pour le chat (F-269, point 125)", () => {
  const history = [
    {
      designation: "Faux plafond BA13",
      unit: "m2" as const,
      unitPriceHtCents: 5400,
      usedOn: "2026-12-01",
      source: "bibliotheque" as const,
    },
    {
      designation: "Faux plafond BA13",
      unit: "m2" as const,
      unitPriceHtCents: 5600,
      usedOn: "2026-11-02",
      source: "devis" as const,
    },
    {
      designation: "Cloison BA13 72/48",
      unit: "m2" as const,
      unitPriceHtCents: 4200,
      usedOn: "2026-10-02",
    },
  ];

  it("classe les prix, la bibliothèque d'abord à ressemblance égale", () => {
    const ranked = rankTenderPrices({ designation: "faux plafond", unit: null }, history);
    expect(ranked.map((r) => [r.unitPriceHtCents, r.source, r.unit])).toEqual([
      [5400, "bibliotheque", "m2"],
      [5600, "devis", "m2"],
    ]);
  });

  it("respecte l'unité demandée et la limite", () => {
    expect(rankTenderPrices({ designation: "faux plafond", unit: "ml" }, history)).toEqual([]);
    expect(rankTenderPrices({ designation: "BA13", unit: null }, history, 2)).toHaveLength(2);
    expect(rankTenderPrices({ designation: "de la", unit: null }, history)).toEqual([]);
  });
});

describe("totaux et écarts", () => {
  const lines = [
    {
      kind: "titre" as const,
      quantityMilli: null,
      architectQuantityMilli: null,
      unitPriceHtCents: null,
    },
    {
      kind: "poste" as const,
      quantityMilli: 77_400,
      architectQuantityMilli: 62_000,
      unitPriceHtCents: 7400,
    },
    {
      kind: "poste" as const,
      quantityMilli: 58_000,
      architectQuantityMilli: 58_000,
      unitPriceHtCents: 1450,
    },
    {
      kind: "poste" as const,
      quantityMilli: 4_000,
      architectQuantityMilli: 4_000,
      unitPriceHtCents: null,
    },
    {
      kind: "poste" as const,
      quantityMilli: null,
      architectQuantityMilli: null,
      unitPriceHtCents: 2000,
    },
  ];

  it("additionne les postes chiffrés et compte ceux qui restent à chiffrer", () => {
    expect(tenderTotals(lines, 2000)).toEqual({
      totalHtCents: 572_760 + 84_100,
      totalTvaCents: 131_372,
      totalTtcCents: 656_860 + 131_372,
      posts: 4,
      priced: 2,
      toPrice: 2,
      options: 0,
      optionsHtCents: 0,
    });
  });

  it("une option se chiffre à part : jamais dans le total, toujours à chiffrer", () => {
    const optional = lines.map((l, i) => ({ ...l, isOption: i === lines.length - 1 }));
    const tiles = lines[1] as (typeof lines)[number];
    const priced = { ...tiles, isOption: true };
    const totals = tenderTotals([...optional, priced], 2000);
    expect(totals.posts).toBe(5);
    expect(totals.options).toBe(2);
    expect(totals.totalHtCents + totals.optionsHtCents).toBe(
      tenderTotals([...lines, tiles], 2000).totalHtCents,
    );
    expect(totals.optionsHtCents).toBeGreaterThan(0);
  });

  it("liste les quantités modifiées et le montant des travaux absents du DPGF", () => {
    expect(tenderGaps(lines)).toEqual({
      changed: 1,
      underestimated: 1,
      underestimatedHtCents: 113_960,
    });
  });
});

describe("DPGF lu dans un PDF", () => {
  it("garde titres et postes, unités et quantités, et repère les lots", () => {
    const reading = normalizeDpgfReading({
      lisible: true,
      est_un_dpgf: true,
      lignes: [
        {
          type: "titre",
          numero: "LOT 05",
          designation: "CARRELAGE, FAÏENCE",
          unite: null,
          quantite: null,
        },
        {
          type: "poste",
          numero: "5.2",
          designation: " Carrelage sol 60 x 60 ",
          unite: "m²",
          quantite: 62,
        },
        { type: "poste", numero: null, designation: "Seuils", unite: "U", quantite: null },
        { type: "poste", numero: "5.9", designation: "", unite: "u", quantite: 1 },
        {
          type: "titre",
          numero: null,
          designation: "TOTAL HT LOT 05",
          unite: null,
          quantite: null,
        },
      ],
    });
    expect(reading.rows).toEqual([
      {
        kind: "titre",
        sheetRow: null,
        code: "LOT 05",
        designation: "CARRELAGE, FAÏENCE",
        unitLabel: null,
        unit: null,
        quantityMilli: null,
        lot: "LOT 05 CARRELAGE, FAÏENCE",
      },
      {
        kind: "poste",
        sheetRow: null,
        code: "5.2",
        designation: "Carrelage sol 60 x 60",
        unitLabel: "m²",
        unit: "m2",
        quantityMilli: 62_000,
        lot: "LOT 05 CARRELAGE, FAÏENCE",
      },
      {
        kind: "poste",
        sheetRow: null,
        code: null,
        designation: "Seuils",
        unitLabel: "U",
        unit: "u",
        quantityMilli: null,
        lot: "LOT 05 CARRELAGE, FAÏENCE",
      },
    ]);
    expect(reading.warnings).toEqual([]);
  });

  it("signale un document illisible ou qui n'est pas un DPGF", () => {
    expect(
      normalizeDpgfReading({ lisible: false, est_un_dpgf: true, lignes: [] }).warnings,
    ).toEqual(["illisible"]);
    expect(
      normalizeDpgfReading({ lisible: true, est_un_dpgf: false, lignes: [] }).warnings,
    ).toEqual(["pas_un_dpgf"]);
  });

  it("décrit la réponse attendue du modèle", () => {
    const schema = dpgfReadingJsonSchema() as { required: string[] };
    expect(schema.required).toEqual(["lisible", "est_un_dpgf", "lignes"]);
  });
});

describe("DPGF repris dans un devis", () => {
  const tender = [
    {
      kind: "titre" as const,
      lot: "LOT 05 CARRELAGE",
      code: "LOT 05",
      designation: "CARRELAGE",
      unit: null,
      quantityMilli: null,
      unitPriceHtCents: null,
    },
    {
      kind: "poste" as const,
      lot: "LOT 05 CARRELAGE",
      code: "5.2",
      designation: "Carrelage sol 60 x 60",
      unit: "m2" as const,
      quantityMilli: 77_400,
      unitPriceHtCents: 7400,
    },
    {
      kind: "poste" as const,
      lot: "LOT 05 CARRELAGE",
      code: "5.6",
      designation: "Seuils",
      unit: "u" as const,
      quantityMilli: 4000,
      unitPriceHtCents: null,
    },
    {
      kind: "poste" as const,
      lot: "LOT 05 CARRELAGE",
      code: null,
      designation: "Installation de chantier",
      unit: null,
      quantityMilli: 1000,
      unitPriceHtCents: 25_000,
    },
    {
      kind: "poste" as const,
      lot: null,
      code: "6.1",
      designation: "Peinture",
      unit: "m2" as const,
      quantityMilli: null,
      unitPriceHtCents: 1200,
    },
  ];

  it("reprend les postes chiffrés, avec le n° et le lot, à la TVA de l'offre", () => {
    expect(tenderQuoteLines(tender, 1000, 0)).toEqual({
      lines: [
        {
          type: "autre",
          designation: "5.2 Carrelage sol 60 x 60",
          description: null,
          section: "LOT 05 CARRELAGE",
          quantityMilli: 77_400,
          unit: "m2",
          unitPriceHtCents: 7400,
          vatRateBp: 1000,
          unitCostCents: null,
          workId: null,
          origin: null,
        },
        {
          type: "autre",
          designation: "Installation de chantier",
          description: null,
          section: "LOT 05 CARRELAGE",
          quantityMilli: 1000,
          unit: "forfait",
          unitPriceHtCents: 25_000,
          vatRateBp: 1000,
          unitCostCents: null,
          workId: null,
          origin: null,
        },
      ],
      skipped: 2,
      truncated: 0,
    });
  });

  it("garde l'ouvrage dont vient le prix, et son coût ; pas pour un prix tapé à la main", () => {
    const post = {
      kind: "poste" as const,
      lot: null,
      code: "5.2",
      designation: "Revêtement de sol",
      unit: "m2" as const,
      quantityMilli: 1000,
      unitPriceHtCents: 7400,
      priceReference: "Carrelage collé 60 x 60",
    };
    const { lines } = tenderQuoteLines(
      [
        { ...post, priceSource: "bibliotheque", unitCostCents: 4100, workId: "w1" },
        { ...post, priceSource: "manuel" },
      ],
      2000,
      0,
    );
    expect(lines[0]).toMatchObject({ unitCostCents: 4100, workId: "w1" });
    expect(lines[0]?.origin).toMatchObject({
      source: "bibliotheque",
      priceRef: "Carrelage collé 60 x 60",
      verified: true,
    });
    expect(lines[1]).toMatchObject({ unitCostCents: null, workId: null, origin: null });
  });

  it("garde entière une désignation plus longue qu'une ligne de devis", () => {
    const long = `Cloison de distribution ${"très détaillée ".repeat(20)}`.trim();
    const { lines } = tenderQuoteLines(
      [
        {
          kind: "poste",
          lot: null,
          code: "3.1",
          designation: long,
          unit: "m2",
          quantityMilli: 1000,
          unitPriceHtCents: 100,
        },
      ],
      2000,
      0,
    );
    expect(lines[0]?.designation).toHaveLength(200);
    expect(lines[0]?.description).toBe(long);
    expect(lines[0]).not.toHaveProperty("section");
  });

  it("s'arrête à la limite de lignes d'un devis", () => {
    const result = tenderQuoteLines(tender, 2000, 499);
    expect(result.lines).toHaveLength(1);
    expect(result.truncated).toBe(1);
  });
});

describe("DPGF réparti sur plusieurs feuilles (F-384)", () => {
  const HEAD = ["N°", "Désignation", "Unité", "Quantité", "P.U. HT", "Total HT"];
  const sheet = (name: string, rows: (string | number | null)[][]) => {
    const parsed = parseDpgfGrid([HEAD, ...rows]);
    if (!parsed) throw new Error("feuille illisible");
    return { name, parsed };
  };
  const carrelage = sheet("Carrelage", [
    ["1.1", "Carrelage grès cérame 60x60", "m²", 42, null, null],
    ["1.2", "Plinthes assorties", "ml", 38, null, null],
  ]);
  const peinture = sheet("Peinture", [["2.1", "Peinture mate sur murs", "m²", 120, null, null]]);

  it("reprend toutes les feuilles, chacune dans son lot", () => {
    const merged = mergeDpgfSheets([carrelage, peinture]);
    expect(merged?.sheets.map((s) => s.name)).toEqual(["Carrelage", "Peinture"]);
    expect(merged?.rows.map((r) => [r.kind, r.lot, r.designation])).toEqual([
      ["titre", "Carrelage", "Carrelage"],
      ["poste", "Carrelage", "Carrelage grès cérame 60x60"],
      ["poste", "Carrelage", "Plinthes assorties"],
      ["titre", "Peinture", "Peinture"],
      ["poste", "Peinture", "Peinture mate sur murs"],
    ]);
    expect(merged?.warnings).toContain("plusieurs_feuilles");
  });

  it("garde l'adresse de chaque ligne pour réécrire le fichier", () => {
    const rows = mergeDpgfSheets([carrelage, peinture])?.rows ?? [];
    const at = rows.map((r) => (r.sheetRow === null ? null : splitSheetRow(r.sheetRow)));
    expect(at).toEqual([
      null,
      { sheet: 0, row: 2 },
      { sheet: 0, row: 3 },
      null,
      { sheet: 1, row: 2 },
    ]);
  });

  it("laisse de côté le récapitulatif et une feuille en double", () => {
    const recap = sheet("RÉCAPITULATIF", [["", "Lot 1 Carrelage", "ens", 1, null, null]]);
    const lots = sheet("Feuil1", [["LOT 1", "Carrelage", "ens", 1, null, null]]);
    const copie = { ...carrelage, name: "Carrelage (2)" };
    const merged = mergeDpgfSheets([recap, lots, carrelage, copie, peinture]);
    expect(merged?.sheets.map((s) => s.name)).toEqual(["Carrelage", "Peinture"]);
  });

  it("ne change rien à un classeur d'une seule feuille", () => {
    const merged = mergeDpgfSheets([carrelage]);
    expect(merged?.rows).toEqual(carrelage.parsed.rows);
    expect(merged?.warnings).toEqual(carrelage.parsed.warnings);
  });

  it("garde une feuille unique même si son nom dit « récapitulatif »", () => {
    const seule = { ...carrelage, name: "Récap DPGF" };
    expect(mergeDpgfSheets([seule])?.sheets).toHaveLength(1);
    expect(mergeDpgfSheets([])).toBeNull();
  });

  it("s'arrête à 1 000 lignes, toutes feuilles comprises, et le dit", () => {
    const long = (name: string) =>
      sheet(
        name,
        Array.from({ length: 700 }, (_, i) => [`${i}`, `${name} poste ${i}`, "u", 1, null, null]),
      );
    const merged = mergeDpgfSheets([long("A"), long("B")]);
    expect(merged?.rows).toHaveLength(MAX_TENDER_LINES);
    expect(merged?.warnings).toContain("tronque");
  });
});
