import { describe, expect, it } from "vitest";
import { fr } from "./fr";
import { withFrenchSpacing } from "./spacing";

const NBSP = "\u00a0";

describe("espaces insécables des textes", () => {
  it("parcourt les textes, les listes et les phrases composées", () => {
    const texts = withFrenchSpacing({
      title: "Un nouveau projet ?",
      list: ["Oui !", "Non"],
      count: (n: number) => `Reste : ${n} €`,
      nested: { quote: () => ({ label: "« Oui »" }) },
      none: null,
      limit: 12,
    });
    expect(texts.title).toBe(`Un nouveau projet${NBSP}?`);
    expect(texts.list).toEqual([`Oui${NBSP}!`, "Non"]);
    expect(texts.count(3)).toBe(`Reste${NBSP}: 3${NBSP}€`);
    expect(texts.nested.quote().label).toBe(`«${NBSP}Oui${NBSP}»`);
    expect(texts.none).toBeNull();
    expect(texts.limit).toBe(12);
  });

  it("aucun texte de l'appli ne laisse une ponctuation seule à la ligne", () => {
    const loose: string[] = [];
    const visit = (value: unknown) => {
      if (typeof value === "string") {
        if (/ [?!:;»€%]|« /.test(value)) loose.push(value);
      } else if (value && typeof value === "object") Object.values(value).forEach(visit);
    };
    visit(fr);
    expect(loose).toEqual([]);
  });
});
