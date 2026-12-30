/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { describe, expect, it } from "vitest";
import {
  cashForecast,
  cashView,
  compareSuppliers,
  fillView,
  isWatch,
  marginView,
  monthView,
  parseCashFacts,
  parsePreparations,
  preparationSaid,
  reviewView,
  type ReviewChantier,
} from "../src";

const flat = (value: unknown) => JSON.stringify(value).replace(/[\u00a0\u202f]/g, " ");
const site = (over: Partial<ReviewChantier> = {}): ReviewChantier => ({
  chantierId: "c1",
  title: "Salle de bain",
  client: "Camille",
  trade: "plomberie",
  signedOn: null,
  doneOn: null,
  signedHtCents: 500_000,
  expensesHtCents: 400_000,
  expenseCount: 4,
  plannedPurchasesCents: 200_000,
  quotedDays: 5,
  workedDays: 7,
  ...over,
});
const none = compareSuppliers([]);

describe("ce qu'elle surveille", () => {
  const cash = (balance: number) =>
    cashForecast(
      parseCashFacts({
        inclus: true,
        solde_cents: balance,
        solde_le: "2027-01-04",
        charges: [{ libelle: "Loyer", montant_cents: 100_000, rythme: "mois", le: "2027-01-15" }],
        devis: [{ chantier_id: "a", chantier: "Cuisine", client: "Inès", montant_cents: 300_000 }],
      })!,
      "2027-01-04",
    );

  it("se tait quand la trésorerie va bien, prévient sinon", () => {
    expect(cashView(null)).toBeNull();
    expect(cashView(cash(5_000_000))).toBeNull();
    const v = cashView(cash(150_000))!;
    expect(v.titre).toBe("Votre compte passe sous zéro lundi 15 février");
    expect(flat(v)).toContain("il manquera jusqu'à 1 500 €");
    expect(v.gestes?.[0]).toMatchObject({ texte: "Relancer le devis" });
  });

  it("propose l'avenant quand la marge fond", () => {
    expect(marginView(site({ expensesHtCents: 100_000 }))).toBeNull();
    expect(marginView(site())?.gestes?.[0]?.demande).toContain("avenant");
  });

  it("fait retenir la leçon d'un chantier", () => {
    expect(reviewView(site({ expenseCount: 0 }))).toBeNull();
    expect(reviewView(site())?.gestes?.[0]?.demande).toContain("Retiens-le");
    expect(reviewView(site({ workedDays: 5, expensesHtCents: 200_000 }))?.gestes).toBeUndefined();
  });

  it("ajoute les achats au conseil du mois", () => {
    const facts = {
      included: true,
      chantiers: [site(), site(), site()],
      quotes: { answered: 0, signed: 0 },
    };
    expect(monthView({ ...facts, chantiers: [] }, none)).toBeNull();
    const line = {
      designation: "Plaque BA13",
      reference: null,
      unit: "u",
      quantityMilli: 100_000,
      on: "2026-12-01",
    };
    const suppliers = compareSuppliers([
      { ...line, supplier: "Point P", unitPriceCents: 900 },
      { ...line, supplier: "Gedimat", unitPriceCents: 720 },
    ]);
    expect(flat(monthView(facts, suppliers))).toContain("vous auriez gagné 180 €");
  });

  it("dit où tiennent les chantiers sans date", () => {
    const c = {
      chantierId: "a",
      title: "Cuisine",
      client: "Inès",
      town: "Nice",
      postalCode: null,
      days: 2,
      totalCents: 1,
    };
    const fill = {
      free: ["2027-01-05", "2027-01-06", "2027-01-07"],
      open: 15,
      proposals: [{ ...c, dates: ["2027-01-05", "2027-01-06"], near: "Nice" }],
      quotes: [],
    };
    const v = fillView(fill, "2027-01-04")!;
    expect(v.raisons?.[0]?.texte).toBe(
      "Inès : du mardi 5 au mercredi 6 janvier, vous êtes déjà à Nice",
    );
    expect(fillView({ ...fill, free: fill.free.slice(0, 2) }, "2027-01-04")).toBeNull();
    expect(fillView({ ...fill, proposals: [] }, "2027-01-04")).toBeNull();
    expect(
      fillView({ ...fill, proposals: [], quotes: [c] }, "2027-01-04")?.gestes?.[0]?.texte,
    ).toBe("Relancer ce devis");
  });

  it("se lit dans la même pile", () => {
    const board = parsePreparations({
      pretes: [{ id: "1", geste: "bilan", statut: "prete", view: { titre: "Salle de bain" } }],
    })!;
    expect(isWatch(board.pretes[0]!.geste)).toBe(true);
    expect(preparationSaid(board.pretes[0]!)).toBe("Salle de bain");
  });
});
