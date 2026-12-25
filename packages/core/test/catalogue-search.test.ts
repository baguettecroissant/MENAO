import { describe, expect, it } from "vitest";
import { indexWorks, relevantWorks, searchWorks } from "../src";

// Lot F-378 : retrouver un ouvrage de la bibliothèque MENAO avec les mots du chantier.

const work = (
  designation: string,
  keywords: string[] = [],
  family = "Divers",
  more: { description?: string; essential?: boolean } = {},
) => ({ designation, keywords, family, ...more });

const works = [
  work("Création d'une prise de courant 16 A", ["prise", "pc", "2p+t", "courant"], "Prises", {
    essential: true,
    description: "Prise avec terre encastrée, raccordée au tableau. Saignée et gaine comprises.",
  }),
  work("Remplacement d'une prise de courant 16 A", ["changer prise"], "Prises"),
  work("Circuit spécialisé 32 A pour plaque de cuisson", ["plaque", "cuisson", "32a"], "Prises"),
  work("Cloison en plaques de plâtre sur ossature 72/48", ["placo", "ba13", "cloison"], "Cloisons"),
  work(
    "Cloison en plaques de plâtre hydrofuges sur ossature 72/48",
    ["placo vert", "hydro", "h1"],
    "Cloisons",
  ),
  work("Pose d'un WC suspendu avec bâti-support", ["wc", "toilettes", "cuvette"], "Sanitaires", {
    description: "Bâti fixé au sol et au mur, plaque de commande et cuvette posées.",
  }),
  work("Câble souple 3G2,5 mm² en apparent", ["cable", "3g2.5"], "Câblage"),
  work("Dépose de l'ancien œil-de-bœuf", ["fenetre ronde"], "Déposes"),
  work("Peinture mate de deux couches sur murs", ["peinture murs"], "Peinture"),
];
const index = indexWorks(works);
const found = (query: string, max?: number) =>
  searchWorks(index, query, max).map((w) => w.designation);

describe("searchWorks : la recherche dans la bibliothèque", () => {
  it("retrouve sans accents, sans pluriel, dans n'importe quel ordre", () => {
    expect(found("prises courant")[0]).toBe("Création d'une prise de courant 16 A");
    expect(found("platre cloison")).toHaveLength(2);
    expect(found("depose oeil de boeuf")).toEqual(["Dépose de l'ancien œil-de-bœuf"]);
  });

  it("« 16a », « 16 A » et « 2,5mm2 » se valent", () => {
    expect(found("prise 16a")).toHaveLength(2);
    expect(found("prise 16 A")).toHaveLength(2);
    expect(found("32 a")).toEqual(["Circuit spécialisé 32 A pour plaque de cuisson"]);
    expect(found("cable 3g2.5")).toEqual(["Câble souple 3G2,5 mm² en apparent"]);
    expect(found("3g 2,5 mm2")).toEqual(["Câble souple 3G2,5 mm² en apparent"]);
  });

  it("connaît les mots du chantier par les mots-clés", () => {
    expect(found("placo")).toHaveLength(2);
    expect(found("placo hydro")).toEqual([
      "Cloison en plaques de plâtre hydrofuges sur ossature 72/48",
    ]);
    expect(found("toilette")).toEqual(["Pose d'un WC suspendu avec bâti-support"]);
  });

  it("tous les mots comptent, les petits mots non", () => {
    expect(found("une prise de courant pour la 16 a")).toHaveLength(2);
    expect(found("prise suspendu")).toEqual([]);
    expect(found("de la")).toEqual([]);
    expect(found("   ")).toEqual([]);
  });

  it("commence par ce qui ressemble le plus, puis par les plus courants", () => {
    expect(found("prise")[0]).toBe("Création d'une prise de courant 16 A");
    // « plaque » : un mot entier avant un mot de la description.
    expect(found("plaque").at(-1)).toBe("Pose d'un WC suspendu avec bâti-support");
    expect(found("prise", 1)).toHaveLength(1);
  });

  it("pardonne une faute de frappe, seulement quand rien ne correspond", () => {
    expect(found("cloisson")).toHaveLength(2);
    expect(found("pientrue murs")).toEqual(["Peinture mate de deux couches sur murs"]);
    expect(found("prisse")[0]).toBe("Création d'une prise de courant 16 A");
    // Un mot court ne se devine pas.
    expect(found("wd")).toEqual([]);
  });
});

describe("relevantWorks : les ouvrages utiles à une demande écrite en français", () => {
  it("garde ce dont la demande parle, le plus parlant d'abord", () => {
    const names = relevantWorks(
      index,
      "Bonjour, je voudrais refaire mes toilettes avec un WC suspendu et ajouter deux prises.",
      4,
    ).map((w) => w.designation);
    expect(names[0]).toBe("Pose d'un WC suspendu avec bâti-support");
    expect(names).toContain("Création d'une prise de courant 16 A");
    expect(names).not.toContain("Peinture mate de deux couches sur murs");
  });

  it("complète avec les ouvrages les plus courants, sans jamais répéter", () => {
    const names = relevantWorks(index, "travaux divers", 3).map((w) => w.designation);
    expect(names).toEqual(["Création d'une prise de courant 16 A"]);
    const all = relevantWorks(index, "prise prise prise", 50);
    expect(new Set(all).size).toBe(all.length);
  });
});
