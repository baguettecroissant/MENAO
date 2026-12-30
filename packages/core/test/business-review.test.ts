/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { describe, expect, it } from "vitest";
import {
  chantierReview,
  marginAlert,
  marginPerDay,
  monthlyAdvice,
  parseReviewFacts,
  raiseFor,
  type ReviewChantier,
} from "../src/business-review";
import { compareSuppliers, parseSupplierLines, type SupplierLine } from "../src/supplier-prices";
import {
  fillDaysSaid,
  type FillCandidate,
  parseFillCandidates,
  planningFill,
} from "../src/planning-fill";
import { SUGGESTED_HOURS, type AgendaItem } from "../src/agenda";

const site = (over: Partial<ReviewChantier> = {}): ReviewChantier => ({
  chantierId: "c1",
  title: "Salle de bain",
  client: "Camille",
  trade: "plomberie",
  signedOn: "2026-10-01",
  doneOn: "2026-11-01",
  signedHtCents: 500_000,
  expensesHtCents: 200_000,
  expenseCount: 4,
  plannedPurchasesCents: 200_000,
  quotedDays: 5,
  workedDays: 5,
  ...over,
});
const flat = (value: unknown) => JSON.stringify(value).replace(/[\u00a0\u202f]/g, " ");

describe("chantierReview", () => {
  it("félicite quand tout s'est passé comme prévu", () => {
    const r = chantierReview(site());
    expect(flat(r.chiffres)).toContain("3 000 €");
    expect(r.chiffres.map((c) => c.nom)).toEqual([
      "Marge",
      "Par jour travaillé",
      "Achats",
      "Durée",
    ]);
    expect(r.points).toEqual([{ texte: "Tout s'est passé comme prévu au devis" }]);
    expect(r.lecon).toBeNull();
  });

  it("tire la leçon des achats et des jours en trop", () => {
    const r = chantierReview(site({ expensesHtCents: 260_000, workedDays: 7 }));
    expect(flat(r.points)).toContain("Achats 30 % au-dessus du prévu, 600 € de plus");
    expect(flat(r.points)).toContain("7 jours de travaux au lieu de 5");
    expect(r.lecon).toBe(
      "Pour un chantier comme « Salle de bain », prévoir 30 % de fournitures en plus et compter 7 jours au lieu de 5",
    );
  });

  it("ne donne pas de marge sans achat rattaché", () => {
    const r = chantierReview(site({ expensesHtCents: 0, expenseCount: 0 }));
    expect(r.chiffres.map((c) => c.nom)).not.toContain("Marge");
    expect(r.points[0]).toMatchObject({ attention: true });
    expect(marginPerDay(site({ expenseCount: 0 }))).toBeNull();
  });

  it("dit une perte", () => {
    const r = chantierReview(site({ expensesHtCents: 560_000, plannedPurchasesCents: null }));
    expect(flat(r.points)).toContain("vous a coûté 600 €");
    expect(r.chiffres[0]?.ton).toBe("mauvais");
  });
});

describe("marginAlert", () => {
  it("se tait tant que la marge tient", () => {
    expect(marginAlert(site())).toBeNull();
    expect(marginAlert(site({ expenseCount: 0 }))).toBeNull();
    // 4 % d'écart : rien à dire.
    expect(marginAlert(site({ expensesHtCents: 208_000 }))).toBeNull();
  });

  it("alerte quand les achats dépassent le prévu, même avec une bonne marge", () => {
    const a = marginAlert(site({ expensesHtCents: 250_000 }))!;
    expect(flat(a.points[0])).toContain("500 € d'achats de plus que prévu (25 %)");
    expect(a.titre).toBe("La marge fond chez Camille");
  });

  it("alerte sous le seuil, puis à perte", () => {
    expect(flat(marginAlert(site({ expensesHtCents: 400_000 })))).toContain("sous 30 %");
    expect(marginAlert(site({ expensesHtCents: 600_000 }))?.dit).toContain(
      "plus qu'il ne rapporte",
    );
  });
});

describe("monthlyAdvice", () => {
  const facts = (chantiers: ReviewChantier[], quotes = { answered: 0, signed: 0 }) => ({
    included: true,
    chantiers,
    quotes,
  });

  it("attend trois chantiers dont la marge est connue", () => {
    expect(monthlyAdvice(facts([site(), site(), site({ expenseCount: 0 })]))).toBeNull();
  });

  it("compare les métiers et chiffre la hausse des prix", () => {
    const paint = site({ trade: "peinture", expensesHtCents: 400_000, title: "Salon" });
    const a = monthlyAdvice(facts([site(), site(), paint, paint]))!;
    expect(flat(a.points)).toContain(
      "Plomberie : ce qui rapporte le plus, 60 % de marge contre 20 % en peinture",
    );
    expect(flat(a.points)).toContain("Montez vos prix en peinture d'environ 15 %");
    expect(a.ask).toContain("peinture");
  });

  it("repère la taille qui rapporte et le taux de signature", () => {
    const small = site({ signedHtCents: 60_000, expensesHtCents: 30_000, workedDays: 2 });
    const a = monthlyAdvice(facts([site(), site(), small, small], { answered: 10, signed: 8 }))!;
    expect(flat(a.points)).toContain("refusez ces derniers");
    expect(flat(a.points)).toContain("il signe 8 fois sur 10");
  });

  it("calcule la hausse qui ramène à la marge visée", () => {
    expect(raiseFor(100_000, 80_000, 30)).toBe(15);
    expect(raiseFor(100_000, 50_000, 30)).toBe(0);
  });

  it("lit la base", () => {
    expect(parseReviewFacts(null)).toBeNull();
    const f = parseReviewFacts({
      inclus: true,
      chantiers: [
        { chantier_id: "a", titre: "T", metier: "peintre", signe_ht_cents: "1000", depenses: 1 },
        {},
      ],
      devis: { repondus: 3, signes: 1 },
    })!;
    expect(f.chantiers).toHaveLength(1);
    expect(f.chantiers[0]).toMatchObject({ signedHtCents: 1000, trade: "peinture" });
  });
});

describe("compareSuppliers", () => {
  const line = (over: Partial<SupplierLine>): SupplierLine => ({
    designation: "Plaque BA13 250x120",
    reference: null,
    unit: "u",
    quantityMilli: 10_000,
    unitPriceCents: 900,
    supplier: "Point P",
    on: "2026-10-01",
    ...over,
  });

  it("trouve le moins cher et compte l'économie", () => {
    const r = compareSuppliers([
      line({}),
      line({ designation: "plaque BA 13 250 x 120", supplier: "Gedimat", unitPriceCents: 720 }),
    ]);
    expect(r.supplies[0]).toMatchObject({ gapPercent: 25, savingCents: 1_800 });
    expect(r.supplies[0]?.prices.map((p) => p.supplier)).toEqual(["Gedimat", "Point P"]);
    expect(r.suppliers[0]).toEqual({ supplier: "Point P", cents: 9_000 });
  });

  it("voit une hausse chez le même fournisseur", () => {
    const r = compareSuppliers([line({}), line({ unitPriceCents: 1_080, on: "2026-12-01" })]);
    expect(r.supplies[0]?.rise).toMatchObject({ supplier: "Point P", percent: 20 });
    expect(r.savingCents).toBe(0);
  });

  it("rapproche par la référence, jamais d'une unité à l'autre ni d'un écart absurde", () => {
    const r = compareSuppliers([
      line({ designation: "Mitigeur", reference: "AB-12", supplier: "Rexel" }),
      line({
        designation: "Mitigeur évier chromé",
        reference: "ab 12",
        supplier: "Cedeo",
        unitPriceCents: 1_200,
      }),
      line({ unit: "m2", supplier: "Autre", unitPriceCents: 400 }),
      line({ designation: "Vis", supplier: "A", unitPriceCents: 10 }),
      line({ designation: "Vis", supplier: "B", unitPriceCents: 990 }),
    ]);
    expect(r.supplies).toHaveLength(1);
    expect(r.supplies[0]?.prices).toHaveLength(2);
    expect(
      parseSupplierLines([{ designation: "x" }, { designation: "Vis", le: "2026-10-01" }]),
    ).toHaveLength(1);
  });
});

describe("planningFill", () => {
  // Lundi 4 janvier 2027, 7 h à Paris.
  const now = new Date("2027-01-04T06:00:00Z");
  const work = (date: string, place: string): AgendaItem =>
    ({
      id: date,
      kind: "chantier",
      start: `${date}T07:00:00Z`,
      durationMinutes: 570,
      title: "x",
      place,
    }) as unknown as AgendaItem;
  const job = (over: Partial<FillCandidate>): FillCandidate => ({
    chantierId: "a",
    title: "Cuisine",
    client: "Inès",
    town: "Nice",
    postalCode: "06000",
    days: 2,
    totalCents: 300_000,
    ...over,
  });
  const base = {
    items: [
      work("2027-01-05", "06600 Antibes"),
      work("2027-01-06", "06600 Antibes"),
      work("2027-01-12", "06000 Nice"),
    ],
    hours: SUGGESTED_HOURS,
    absences: [{ startsOn: "2027-01-20", endsOn: "2027-01-25" }],
    quotes: [],
    now,
  };

  it("compte les jours libres et range le chantier près d'un autre", () => {
    const f = planningFill({ ...base, toPlan: [job({})] });
    expect(f.free.slice(0, 4)).toEqual(["2027-01-07", "2027-01-08", "2027-01-11", "2027-01-13"]);
    expect(f.proposals[0]).toMatchObject({ near: "Nice", dates: ["2027-01-08", "2027-01-11"] });
  });

  it("ne donne jamais le même jour à deux chantiers, et laisse ce qui ne rentre pas", () => {
    const f = planningFill({
      ...base,
      toPlan: [
        job({ chantierId: "b", town: null, days: 3, totalCents: 900_000 }),
        job({}),
        job({ chantierId: "c", days: 15, totalCents: 1 }),
      ],
    });
    const days = f.proposals.flatMap((p) => p.dates);
    expect(new Set(days).size).toBe(days.length);
    expect(f.proposals.map((p) => p.chantierId)).toEqual(["b", "a"]);
  });

  it("lit la base", () => {
    expect(
      parseFillCandidates([
        { chantier_id: "a", titre: "T", jours: 0, total_ttc_cents: 5, attend_acompte: true },
        {},
      ]),
    ).toMatchObject([{ chantierId: "a", days: null, totalCents: 5, waitsDeposit: true }]);
  });

  it("dit les jours en français", () => {
    expect(fillDaysSaid(["2027-01-05"])).toBe("mardi 5 janvier");
    expect(fillDaysSaid(["2027-01-05", "2027-01-07"])).toBe("du mardi 5 au jeudi 7 janvier");
    expect(fillDaysSaid(["2027-01-29", "2027-02-01"])).toBe(
      "du vendredi 29 janvier au lundi 1er février",
    );
  });
});
