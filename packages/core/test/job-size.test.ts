import { describe, expect, it } from "vitest";
import { PRESTATIONS, type Prestation } from "../src/job-size-catalog";
import {
  BUDGET_RANGES_CENTS,
  JOB_SIZE_CLASSES,
  JOB_SIZE_CLASS_RANGES,
  JOB_SIZE_STEPS_CENTS,
  JOB_SIZE_SURFACE_KEYS,
  artisanJobRangeFromBudgetMinimum,
  estimateJobSize,
  isJobSizeStep,
  isValidJobRange,
  jobRangesOverlap,
  jobSizeClassDistance,
  jobSizeClassOf,
  jobSizeClassOfValue,
  jobSizeVariants,
  type JobSizeEstimate,
} from "../src/job-size";

const source = [{ label: "Fixture de test", url: "", date: "2026-12" }];
const prestation = (p: Omit<Prestation, "sources" | "keywords">): Prestation => ({
  ...p,
  keywords: [],
  sources: source,
});

/** Barème de test, indépendant du barème réel (qui évolue). */
const CATALOG: Prestation[] = [
  prestation({
    code: "remplacement-robinet",
    trade: "plombier",
    workType: "sanitaires",
    label: "Remplacer un robinet",
    unit: "forfait",
    lowCents: 8000,
    highCents: 40000,
  }),
  prestation({
    code: "recherche-fuite",
    trade: "plombier",
    workType: "depannage",
    label: "Réparer une fuite",
    unit: "forfait",
    lowCents: 9000,
    highCents: 35000,
  }),
  prestation({
    code: "salle-de-bains-complete",
    trade: "plombier",
    workType: "sanitaires",
    label: "Rénover une salle de bains",
    unit: "m2",
    lowCents: 120000,
    highCents: 350000,
    typicalQty: { low: 4, high: 8 },
  }),
  prestation({
    code: "renovation-complete-logement",
    trade: "macon",
    workType: "renovation",
    label: "Rénovation complète d'un logement",
    unit: "m2",
    lowCents: 80000,
    highCents: 180000,
    typicalQty: { low: 60, high: 120 },
  }),
  prestation({
    code: "carrelage-sol",
    trade: "carreleur",
    workType: "pose_carrelage",
    label: "Poser du carrelage au sol",
    unit: "m2",
    lowCents: 5000,
    highCents: 12000,
    typicalQty: { low: 10, high: 30 },
  }),
  prestation({
    code: "tableau-electrique",
    trade: "electricien",
    workType: "tableau",
    label: "Remplacer le tableau électrique",
    unit: "forfait",
    lowCents: 80000,
    highCents: 250000,
  }),
];

const RANGES = {
  workTypes: {
    peinture_interieure: { lowCents: 50000, highCents: 800000 },
    debouchage: { lowCents: 10000, highCents: 60000 },
  },
  trades: { peintre: { lowCents: 30000, highCents: 2000000 } },
};

/** Élément présent (échoue sinon), pour éviter les assertions non nulles. */
function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("valeur absente");
  return value;
}

const estimate = (input: Parameters<typeof estimateJobSize>[0]) =>
  estimateJobSize(input, CATALOG, RANGES);

/** Montant (en euros) contenu dans la fourchette, bornes comprises. */
const contains = (e: JobSizeEstimate, euros: number) =>
  e.minCents <= euros * 100 && (e.maxCents === null || euros * 100 <= e.maxCents);

describe("curseur de l'artisan", () => {
  it("paliers : de 0 à 100 000 €, en centimes", () => {
    expect(JOB_SIZE_STEPS_CENTS).toEqual([
      0, 30000, 100000, 300000, 500000, 1000000, 2000000, 5000000, 10000000,
    ]);
    expect(isJobSizeStep(100000)).toBe(true);
    expect(isJobSizeStep(150000)).toBe(false);
    expect(isJobSizeStep("100000")).toBe(false);
    expect(isJobSizeStep(null)).toBe(false);
  });

  it("plage valide : paliers, minimum sous le maximum, null pour sans limite", () => {
    expect(isValidJobRange(0, null)).toBe(true);
    expect(isValidJobRange(100000, null)).toBe(true);
    expect(isValidJobRange(0, 1000000)).toBe(true);
    expect(isValidJobRange(1000000, 1000000)).toBe(false);
    expect(isValidJobRange(1000000, 500000)).toBe(false);
    expect(isValidJobRange(123, null)).toBe(false);
    expect(isValidJobRange(0, 123)).toBe(false);
  });

  it("reprise de l'ancien budget minimum", () => {
    expect(artisanJobRangeFromBudgetMinimum(null)).toEqual({ minCents: 0, maxCents: null });
    expect(artisanJobRangeFromBudgetMinimum("1000_5000")).toEqual({
      minCents: 100000,
      maxCents: null,
    });
    expect(artisanJobRangeFromBudgetMinimum("5000_15000").minCents).toBe(500000);
    expect(artisanJobRangeFromBudgetMinimum("15000_50000").minCents).toBe(1000000);
    expect(artisanJobRangeFromBudgetMinimum("plus_50000").minCents).toBe(5000000);
    expect(artisanJobRangeFromBudgetMinimum("moins_1000").minCents).toBe(0);
    for (const t of ["1000_5000", "5000_15000", "15000_50000", "plus_50000"]) {
      expect(isJobSizeStep(artisanJobRangeFromBudgetMinimum(t).minCents)).toBe(true);
    }
  });

  it("chevauchement : se toucher ne suffit pas, null = sans limite", () => {
    expect(jobRangesOverlap(0, null, 100000, null)).toBe(true);
    expect(jobRangesOverlap(4000, 64000, 100000, null)).toBe(false);
    expect(jobRangesOverlap(4000, 64000, 0, 1000000)).toBe(true);
    // Budget 1 000-5 000 € et artisan « à partir de 5 000 € » : non (comme l'ancien minimum).
    expect(jobRangesOverlap(100000, 500000, 500000, null)).toBe(false);
    expect(jobRangesOverlap(500000, 1500000, 500000, null)).toBe(true);
    expect(jobRangesOverlap(5000000, null, 0, 1000000)).toBe(false);
    expect(jobRangesOverlap(5000000, null, 0, null)).toBe(true);
    // Fourchette réduite à un point.
    expect(jobRangesOverlap(200000, 200000, 100000, 300000)).toBe(true);
    expect(jobRangesOverlap(300000, 300000, 100000, 300000)).toBe(false);
  });
});

describe("classes de taille", () => {
  it("seuils : 1 000, 5 000 et 30 000 €", () => {
    expect(jobSizeClassOfValue(0)).toBe("depannage");
    expect(jobSizeClassOfValue(99999)).toBe("depannage");
    expect(jobSizeClassOfValue(100000)).toBe("petits_travaux");
    expect(jobSizeClassOfValue(500000)).toBe("renovation");
    expect(jobSizeClassOfValue(3000000)).toBe("gros_chantier");
  });

  it("classe d'une fourchette, y compris ses propres fourchettes larges", () => {
    for (const c of JOB_SIZE_CLASSES) {
      const r = JOB_SIZE_CLASS_RANGES[c];
      expect(jobSizeClassOf(r.minCents, r.maxCents)).toBe(c);
    }
    expect(jobSizeClassOf(0, null)).toBeNull();
    expect(jobSizeClassOf(5000000, null)).toBe("gros_chantier");
    expect(jobSizeClassOf(0, 100000)).toBe("depannage");
  });

  it("tranches de budget : chacune dans la classe attendue", () => {
    const classOf = (t: string) => {
      const b = present(BUDGET_RANGES_CENTS[t]);
      return jobSizeClassOf(b.minCents, b.maxCents);
    };
    expect(classOf("moins_1000")).toBe("depannage");
    expect(classOf("1000_5000")).toBe("petits_travaux");
    expect(classOf("5000_15000")).toBe("renovation");
    expect(classOf("15000_50000")).toBe("renovation");
    expect(classOf("plus_50000")).toBe("gros_chantier");
  });

  it("écart de classes", () => {
    expect(jobSizeClassDistance("depannage", "depannage")).toBe(0);
    expect(jobSizeClassDistance("depannage", "renovation")).toBe(2);
    expect(jobSizeClassDistance("gros_chantier", "depannage")).toBe(3);
  });
});

describe("estimation d'une demande", () => {
  it("robinet : petite fourchette, jamais montrée à une entreprise à partir de 1 000 €", () => {
    const e = estimate({
      prestations: [{ code: "remplacement-robinet" }],
      aiClass: "depannage",
      aiConfidence: "haute",
    });
    expect(e.basis).toBe("bareme");
    expect(e.confidence).toBe("haute");
    expect(e.sizeClass).toBe("depannage");
    // 80-400 € élargis ×0,8 / ×1,25 : 64-500 €, arrondis à 60-500 € (pas de 10 €).
    expect(e.minCents).toBe(6000);
    expect(e.maxCents).toBe(50000);
    expect(jobRangesOverlap(e.minCents, e.maxCents, 100000, null)).toBe(false);
    expect(jobRangesOverlap(e.minCents, e.maxCents, 0, 1000000)).toBe(true);
    expect(e.prestations).toEqual([{ code: "remplacement-robinet", qty: null }]);
  });

  it("fuite, confiance moyenne par défaut", () => {
    const e = estimate({ prestations: [{ code: "recherche-fuite" }] });
    expect(e.confidence).toBe("moyenne");
    // 90-350 € ×0,6 / ×1,6 : 54-560 €, arrondis à 50-560 €.
    expect(e.minCents).toBe(5000);
    expect(e.maxCents).toBe(56000);
    expect(e.sizeClass).toBe("depannage");
  });

  it("trois robinets : le forfait est multiplié", () => {
    const e = estimate({
      prestations: [{ code: "remplacement-robinet", quantite: 3 }],
      aiConfidence: "haute",
    });
    expect(e.minCents).toBe(19000);
    expect(e.maxCents).toBe(150000);
    expect(e.prestations).toEqual([{ code: "remplacement-robinet", qty: 3 }]);
  });

  it("salle de bains de 6 m² : quantité dite d'abord", () => {
    const e = estimate({
      prestations: [{ code: "salle-de-bains-complete", quantite: 6 }],
      aiClass: "renovation",
      aiConfidence: "haute",
      surface: "20_50",
    });
    // 7 200-21 000 € ×0,8 / ×1,25 : 5 760-26 250 €.
    expect(e.minCents).toBe(570000);
    expect(e.maxCents).toBe(2700000);
    expect(e.sizeClass).toBe("renovation");
    expect(contains(e, 12000)).toBe(true);
  });

  it("surface de la tranche quand la quantité n'est pas dite, sinon quantité courante", () => {
    const withSurface = estimate({
      prestations: [{ code: "salle-de-bains-complete" }],
      aiConfidence: "haute",
      surface: "moins_10",
    });
    // 2-10 m² : 2 400-35 000 € ×0,8 / ×1,25.
    expect(withSurface.minCents).toBe(190000);
    expect(withSurface.maxCents).toBe(4400000);
    const typical = estimate({
      prestations: [{ code: "salle-de-bains-complete" }],
      aiConfidence: "haute",
    });
    // 4-8 m² : 4 800-28 000 € ×0,8 / ×1,25.
    expect(typical.minCents).toBe(380000);
    expect(typical.maxCents).toBe(3500000);
  });

  it("plusieurs pièces sans surface : seul le haut est élargi", () => {
    const one = estimate({ prestations: [{ code: "carrelage-sol" }], aiConfidence: "haute" });
    const three = estimate({
      prestations: [{ code: "carrelage-sol" }],
      aiConfidence: "haute",
      roomCount: 3,
    });
    expect(three.minCents).toBe(one.minCents);
    expect(present(three.maxCents)).toBeGreaterThan(present(one.maxCents));
  });

  it("maison complète : gros chantier, aucun plafond trop bas", () => {
    const e = estimate({
      prestations: [{ code: "renovation-complete-logement", quantite: 110 }],
      aiClass: "gros_chantier",
      aiConfidence: "haute",
      surface: "plus_50",
    });
    expect(e.sizeClass).toBe("gros_chantier");
    expect(e.minCents).toBeGreaterThan(5000000);
    expect(jobRangesOverlap(e.minCents, e.maxCents, 0, 1000000)).toBe(false);
    expect(jobRangesOverlap(e.minCents, e.maxCents, 5000000, null)).toBe(true);
  });

  it("budget du particulier prioritaire sur tout le reste", () => {
    const e = estimate({
      budget: "15000_50000",
      prestations: [{ code: "remplacement-robinet" }],
      aiClass: "depannage",
      aiConfidence: "haute",
    });
    expect(e).toEqual({
      minCents: 1500000,
      maxCents: 5000000,
      sizeClass: "renovation",
      confidence: "haute",
      basis: "budget",
      prestations: [{ code: "remplacement-robinet", qty: null }],
    });
    const plus = estimate({ budget: "plus_50000" });
    expect(plus.maxCents).toBeNull();
    expect(plus.minCents).toBe(5000000);
  });

  it("barème et IA incohérents : union des deux, confiance abaissée", () => {
    const e = estimate({
      prestations: [{ code: "remplacement-robinet" }],
      aiClass: "gros_chantier",
      aiConfidence: "haute",
    });
    expect(e.confidence).toBe("moyenne");
    expect(e.minCents).toBe(6000);
    expect(e.maxCents).toBeNull();
    // Cohérents (chevauchement) : la fourchette du barème seule.
    const ok = estimate({
      prestations: [{ code: "remplacement-robinet" }],
      aiClass: "petits_travaux",
      aiConfidence: "haute",
    });
    expect(ok.confidence).toBe("haute");
    expect(ok.maxCents).toBe(50000);
    // Confiance déjà faible : reste faible.
    const weak = estimate({
      prestations: [{ code: "salle-de-bains-complete" }],
      aiClass: "depannage",
      aiConfidence: "faible",
    });
    expect(weak.confidence).toBe("faible");
    expect(weak.minCents).toBe(0);
  });

  it("taille de l'IA seule ; élargie aux classes voisines si la confiance est faible", () => {
    const e = estimate({ aiClass: "petits_travaux", aiConfidence: "moyenne" });
    expect(e).toMatchObject({ minCents: 50000, maxCents: 600000, basis: "ia" });
    expect(e.sizeClass).toBe("petits_travaux");
    const weak = estimate({ aiClass: "petits_travaux", aiConfidence: "faible" });
    expect(weak).toMatchObject({ minCents: 0, maxCents: 4000000, confidence: "faible" });
    const big = estimate({ aiClass: "gros_chantier", aiConfidence: "faible" });
    expect(big.maxCents).toBeNull();
    expect(big.minCents).toBe(300000);
  });

  it("types de travaux, puis métier, puis rien de connu", () => {
    const works = estimate({ workTypeCodes: ["peinture_interieure", "debouchage", "inconnu"] });
    expect(works).toMatchObject({
      minCents: 10000,
      maxCents: 800000,
      basis: "type_travaux",
      confidence: "faible",
    });
    const trade = estimate({ tradeCode: "peintre", workTypeCodes: ["inconnu"] });
    expect(trade).toMatchObject({ minCents: 30000, maxCents: 2000000, basis: "type_travaux" });
    const nothing = estimate({ tradeCode: "inconnu" });
    expect(nothing).toEqual({
      minCents: 0,
      maxCents: null,
      sizeClass: null,
      confidence: "faible",
      basis: "inconnu",
      prestations: [],
    });
  });

  it("plusieurs prestations : prix additionnés ; codes inconnus et doublons écartés", () => {
    const e = estimate({
      prestations: [
        { code: "salle-de-bains-complete", quantite: 5 },
        { code: "tableau-electrique" },
        { code: "salle-de-bains-complete" },
        { code: "piscine-inventee" },
      ],
      aiClass: "renovation",
      aiConfidence: "moyenne",
    });
    // 6 000 + 800 = 6 800 € et 17 500 + 2 500 = 20 000 €, ×0,6 / ×1,6.
    expect(e.minCents).toBe(400000);
    expect(e.maxCents).toBe(3200000);
    expect(e.prestations).toEqual([
      { code: "salle-de-bains-complete", qty: 5 },
      { code: "tableau-electrique", qty: null },
    ]);
  });

  it("quantité absurde ignorée", () => {
    const e = estimate({
      prestations: [{ code: "carrelage-sol", quantite: 1e7 }],
      aiConfidence: "haute",
    });
    expect(e.prestations).toEqual([{ code: "carrelage-sol", qty: null }]);
    expect(
      estimate({ prestations: [{ code: "carrelage-sol", quantite: -3 }] }).prestations,
    ).toEqual([{ code: "carrelage-sol", qty: null }]);
  });

  it("classe ou confiance inconnues : ignorées", () => {
    const e = estimate({ aiClass: "énorme", aiConfidence: "totale" });
    expect(e.basis).toBe("inconnu");
  });

  it("bornes arrondies à deux chiffres significatifs, maximum toujours au-dessus du minimum", () => {
    const e = estimate({ prestations: [{ code: "carrelage-sol", quantite: 13 }] });
    for (const v of [e.minCents, present(e.maxCents)]) {
      const digits = String(v).replace(/0+$/, "");
      expect(digits.length).toBeLessThanOrEqual(2);
    }
    expect(present(e.maxCents)).toBeGreaterThan(e.minCents);
  });
});

describe("variantes enregistrées (plusieurs métiers, surface modifiée)", () => {
  const variants = jobSizeVariants(
    {
      prestations: [
        { code: "salle-de-bains-complete", quantite: 6 },
        { code: "carrelage-sol" },
        { code: "tableau-electrique" },
      ],
      aiClass: "renovation",
      aiConfidence: "haute",
      tradeCode: "plombier",
      workTypeCodes: ["sanitaires"],
    },
    [
      { tradeCode: "carreleur", workTypeCodes: ["pose_carrelage"] },
      { tradeCode: "electricien", workTypeCodes: ["tableau"] },
      { tradeCode: "peintre", workTypeCodes: [] },
      { tradeCode: "plombier", workTypeCodes: [] },
    ],
    "2026-12-20T10:00:00.000Z",
    CATALOG,
    RANGES,
  );

  it("une estimation par métier et par surface", () => {
    expect(variants.main).toBe("plombier");
    expect(Object.keys(variants.by_trade).sort()).toEqual([
      "carreleur",
      "electricien",
      "peintre",
      "plombier",
    ]);
    for (const trade of Object.values(variants.by_trade)) {
      expect(Object.keys(trade)).toEqual([...JOB_SIZE_SURFACE_KEYS]);
    }
  });

  it("le métier principal porte le chantier entier ; un lot ses seules prestations", () => {
    const main = present(variants.by_trade.plombier).aucune;
    const elec = present(variants.by_trade.electricien).aucune;
    expect(main.basis).toBe("bareme");
    expect(elec.basis).toBe("bareme");
    expect(elec.prestations).toEqual([{ code: "tableau-electrique", qty: null }]);
    expect(present(elec.max_cents)).toBeLessThan(present(main.max_cents));
    expect(elec.size_class).toBe("petits_travaux");
  });

  it("lot sans prestation ni fourchette : de 0 au plafond du chantier", () => {
    const peintre = present(variants.by_trade.peintre).aucune;
    // Fourchette du métier peintre (300-20 000 €), plafonnée par le chantier entier.
    expect(peintre.basis).toBe("type_travaux");
    expect(present(peintre.max_cents)).toBeLessThanOrEqual(
      present(present(variants.by_trade.plombier).aucune.max_cents),
    );
    const none = jobSizeVariants(
      { prestations: [{ code: "remplacement-robinet" }], tradeCode: "plombier" },
      [{ tradeCode: "maconnerie-inconnue", workTypeCodes: [] }],
      "2026-12-20T10:00:00.000Z",
      CATALOG,
      RANGES,
    );
    const lot = present(none.by_trade["maconnerie-inconnue"]).aucune;
    expect(lot.basis).toBe("inconnu");
    expect(lot.min_cents).toBe(0);
    expect(lot.max_cents).toBe(present(none.by_trade.plombier).aucune.max_cents);
  });

  it("la surface change la variante des prestations au m² sans quantité dite", () => {
    const carreleur = present(variants.by_trade.carreleur);
    expect(present(carreleur.plus_50.max_cents)).toBeGreaterThan(
      present(carreleur.moins_10.max_cents),
    );
    // Quantité dite (6 m²) : la surface n'y change rien.
    const main = present(
      jobSizeVariants(
        { prestations: [{ code: "salle-de-bains-complete", quantite: 6 }], tradeCode: "plombier" },
        [],
        "2026-12-20T10:00:00.000Z",
        CATALOG,
        RANGES,
      ).by_trade.plombier,
    );
    expect(main.plus_50).toEqual(main.aucune);
  });

  it("sans métier : clé « _ »", () => {
    const v = jobSizeVariants({ aiClass: "depannage" }, [], "x", CATALOG, RANGES);
    expect(Object.keys(v.by_trade)).toEqual(["_"]);
    expect(present(v.by_trade._).aucune.basis).toBe("ia");
  });
});

describe("barème réel", () => {
  it("chaque prestation donne une fourchette valide, quelle que soit la surface", () => {
    for (const p of PRESTATIONS) {
      for (const surface of [null, "moins_10", "10_20", "20_50", "plus_50"]) {
        const e = estimateJobSize({ prestations: [{ code: p.code }], surface });
        expect(e.basis).toBe("bareme");
        expect(e.minCents).toBeGreaterThanOrEqual(0);
        expect(e.maxCents).not.toBeNull();
        expect(present(e.maxCents)).toBeGreaterThan(e.minCents);
        expect(Number.isInteger(e.minCents) && Number.isInteger(e.maxCents)).toBe(true);
        expect(e.sizeClass).not.toBeNull();
      }
    }
  });

  it("codes uniques, prix bas sous les prix hauts", () => {
    expect(new Set(PRESTATIONS.map((p) => p.code)).size).toBe(PRESTATIONS.length);
    for (const p of PRESTATIONS) {
      expect(p.lowCents).toBeLessThanOrEqual(p.highCents);
      expect(Number.isInteger(p.lowCents) && Number.isInteger(p.highCents)).toBe(true);
    }
  });
});
