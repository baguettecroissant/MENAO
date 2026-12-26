import { describe, expect, it } from "vitest";
import { firstPlanPage, planPagesFor } from "../src/plan-page-choice";

const PAGES = [
  "Page de garde",
  "Plan de niveau RDC",
  "Électricité RDC",
  "Cloisons RDC",
  "Sols RDC",
  "Plomberie",
  "Coupe",
  "Menuiseries",
  "Faux plafonds",
  "Démolition RDC",
  "Façades",
  "Plan de toiture",
  "Plan de masse",
].map((name, i) => ({ index: 1001 + i, name }));
const first = (designation: string, pages = PAGES) => {
  const { indexes } = planPagesFor(designation, pages);
  return pages.find((p) => p.index === indexes[0])?.name;
};

describe("planPagesFor : le plan où un poste se mesure", () => {
  it("ouvre le plan qui parle du poste", () => {
    expect(first("Couverture en tuiles canal")).toBe("Plan de toiture");
    expect(first("Gouttière zinc demi-ronde")).toBe("Plan de toiture");
    expect(first("Ravalement de façade, enduit gratté")).toBe("Façades");
    expect(first("Prise 16 A + T")).toBe("Électricité RDC");
    expect(first("WC suspendu")).toBe("Plomberie");
    expect(first("Porte à galandage 83 × 204")).toBe("Menuiseries");
    expect(first("Cloison BA13 72/48")).toBe("Cloisons RDC");
    expect(first("Dépose du carrelage existant")).toBe("Démolition RDC");
    expect(first("Clôture grillagée")).toBe("Plan de masse");
  });
  it("sans plan de toiture : le plan de masse, puis les façades", () => {
    const less = PAGES.filter((p) => p.name !== "Plan de toiture");
    expect(first("Couverture en tuiles", less)).toBe("Plan de masse");
    expect(
      first(
        "Couverture en tuiles",
        less.filter((p) => p.name !== "Plan de masse"),
      ),
    ).toBe("Façades");
  });
  it("poste sans sujet : un plan de niveau, jamais la page de garde", () => {
    expect(first("Nettoyage de fin de chantier")).toBe("Plan de niveau RDC");
    expect(planPagesFor("Nettoyage", PAGES).themed).toBe(0);
    expect(planPagesFor("Nettoyage", PAGES).indexes.at(-1)).toBe(1001);
    expect(planPagesFor("Prise 16 A", PAGES).themed).toBe(1);
  });
  it("dit si le poste est hors des pièces du logement", () => {
    expect(planPagesFor("Couverture en tuiles", PAGES).outside).toBe(true);
    expect(planPagesFor("Enduit de façade", PAGES).outside).toBe(true);
    expect(planPagesFor("Carrelage du séjour", PAGES).outside).toBe(false);
  });
  it("garde l'ordre des plans à égalité, et rien ne se perd", () => {
    const two = [
      { index: 1002, name: "Électricité RDC" },
      { index: 1003, name: "Électricité R+1" },
    ];
    expect(planPagesFor("Spot encastré", two)).toMatchObject({ indexes: [1002, 1003], themed: 2 });
    expect(planPagesFor("Spot encastré", PAGES).indexes).toHaveLength(PAGES.length);
    expect(planPagesFor("Spot encastré", [])).toMatchObject({ indexes: [], themed: 0 });
  });
});

describe("firstPlanPage : le plan montré à l'ouverture", () => {
  it("passe la page de garde et prend le premier plan de niveau", () => {
    expect(firstPlanPage(PAGES)).toBe(1002);
    expect(firstPlanPage([...PAGES].reverse())).toBe(1002);
  });
  it("à défaut, la première page qui montre un plan ; sinon rien", () => {
    expect(
      firstPlanPage([
        { index: 1001, name: "Sommaire" },
        { index: 1002, name: "Coupe" },
      ]),
    ).toBe(1002);
    expect(firstPlanPage([{ index: 1001, name: "Page de garde" }])).toBeNull();
    expect(firstPlanPage([])).toBeNull();
  });
});
