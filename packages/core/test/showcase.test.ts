import { describe, expect, it } from "vitest";
import {
  canAskShowcase,
  canShowcase,
  parsePublicShowcases,
  SHOWCASE_TITLE_MAX,
  showcaseError,
  showcaseMessage,
  showcaseOf,
  showcasePhotos,
  showcaseTitle,
} from "../src/showcase";

const row = {
  id: "s1",
  title: "Une douche à la place du bain",
  body: null,
  before_path: "c1/a.jpg",
  after_path: "c1/b.jpg",
  status: "demandee",
  answered_at: null,
  declared: false,
};

describe("avant et après (F-490)", () => {
  it("une fois les travaux finis", () => {
    expect(canShowcase("cloture")).toBe(true);
    expect(canShowcase("en_cours")).toBe(false);
    expect(canShowcase("en_litige")).toBe(false);
  });
  it("propose la première et la dernière photo", () => {
    const photos = [
      { path: "c", at: "2026-12-20" },
      { path: "a", at: "2026-12-01" },
      { path: "b", at: "2026-12-10" },
    ];
    expect(showcasePhotos(photos)).toMatchObject({ before: "a", after: "c" });
    expect(showcasePhotos(photos.slice(0, 1))).toMatchObject({ before: null, after: "c" });
    expect(showcasePhotos([])).toEqual({ all: [], before: null, after: null });
  });
  it("un non reste un non", () => {
    const at = (status: string, more = {}) => showcaseOf({ ...row, status, ...more });
    expect(canAskShowcase(null)).toBe(true);
    expect(canAskShowcase(at("refusee"))).toBe(false);
    expect(canAskShowcase(at("demandee"))).toBe(false);
    expect(canAskShowcase(at("retiree"))).toBe(true);
    expect(canAskShowcase(at("retiree", { answered_at: "2026-12-31" }))).toBe(false);
    expect(canAskShowcase(at("retiree", { answered_at: "2026-12-31", declared: true }))).toBe(true);
    expect(at("inconnu")).toBeNull();
  });
  it("dit ce qui manque", () => {
    const draft = {
      title: "Douche",
      body: "",
      before: "a",
      after: "b",
      declares: false,
      agreed: false,
    };
    expect(showcaseError(draft)).toBeNull();
    expect(showcaseError({ ...draft, after: "a" })).toBe("photo");
    expect(showcaseError({ ...draft, title: "D" })).toBe("titre");
    expect(showcaseError({ ...draft, body: "x".repeat(401) })).toBe("texte");
    expect(showcaseError({ ...draft, declares: true })).toBe("accord");
  });
  it("coupe un titre trop long entre deux mots", () => {
    expect(showcaseTitle("Salon et deux chambres à repeindre")).toBe("Salon et deux chambres");
    expect(showcaseTitle("Douche à l'italienne")).toBe("Douche à l'italienne");
    const long = showcaseTitle(
      "Remplacement de la baignoire par une douche à l'italienne avec receveur extra-plat et paroi en verre",
    );
    expect(long.length).toBeLessThanOrEqual(SHOWCASE_TITLE_MAX);
    expect(long).toMatch(/ avec receveur…$|receveur extra-plat…$/);
    expect(showcaseTitle("  Une  douche ")).toBe("Une douche");
  });
  it("écrit au client avec ou sans prénom", () => {
    expect(showcaseMessage("Camille")).toMatch(/^Bonjour Camille, /);
    expect(showcaseMessage(null)).toMatch(/^Bonjour, /);
  });
  it("lit la fiche publique sans planter", () => {
    expect(
      parsePublicShowcases([
        { id: "s1", titre: "Douche", texte: null, avant: null, apres: "a/b.jpg", ville: "Nice" },
        { id: "s2", titre: "Sans photo" },
        null,
      ]),
    ).toEqual([
      { id: "s1", title: "Douche", body: null, before: null, after: "a/b.jpg", city: "Nice" },
    ]);
    expect(parsePublicShowcases(null)).toEqual([]);
  });
});
