import { describe, expect, it } from "vitest";
import { closeWorks, indexWorks, mergeWorkIndexes, relevantWorks, searchWorks } from "../src";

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

describe("closeWorks : une recherche courte du chat", () => {
  const works = indexWorks([
    { designation: "Parquet stratifié, pose flottante sur sous-couche" },
    { designation: "Pose d'un bloc-porte" },
    { designation: "Carrelage grès cérame 60 x 60 cm, pose collée" },
    { designation: "Carrelage grès cérame 30x60, pose collée" },
  ]);
  const names = (text: string) => closeWorks(works, text, 5).map((w) => w.designation.slice(0, 22));

  it("tous les mots d'abord, puis l'essentiel de la demande", () => {
    expect(names("parquet stratifié flottant chêne")).toEqual(["Parquet stratifié, pos"]);
    expect(closeWorks(works, "carrelage 60x60", 5)[0]?.designation).toMatch(/60 x 60/);
    expect(names("carrelage grès cérame 60 × 60 cm rectifié")[0]).toBe("Carrelage grès cérame ");
  });

  it("rien d'approchant : rien, même avec un mot en commun", () => {
    expect(names("pose de moquette en dalles")).toEqual([]);
    expect(names("tableau électrique")).toEqual([]);
  });
});

describe("mergeWorkIndexes : plusieurs métiers cherchés ensemble", () => {
  const coded = (code: string, designation: string, keywords: string[] = []) => ({
    code,
    ...work(designation, keywords),
  });
  const plumber = [
    coded("plb_wc", "Pose d'un WC suspendu", ["toilettes"]),
    coded("plb_evier", "Pose d'un évier"),
  ];
  const tiler = [
    coded("car_sol", "Carrelage collé au sol", ["toilettes"]),
    coded("car_plinthe", "Pose de plinthes en carrelage"),
  ];
  const parts = [indexWorks(plumber), indexWorks(tiler)];
  const codes = (list: readonly { code: string }[]) => list.map((w) => w.code);

  it("donne les mêmes réponses qu'une préparation d'un seul bloc", () => {
    const whole = indexWorks([...plumber, ...tiler]);
    const merged = mergeWorkIndexes(parts);
    for (const query of ["pose", "toilettes", "carrelage", "carelage", "évier"]) {
      expect(codes(searchWorks(merged, query))).toEqual(codes(searchWorks(whole, query)));
    }
    expect(merged.frequency).toEqual(whole.frequency);
    expect(codes(merged.works)).toEqual(["plb_wc", "plb_evier", "car_sol", "car_plinthe"]);
  });

  it("laisse de côté les ouvrages que l'artisan a adaptés", () => {
    const merged = mergeWorkIndexes(parts, new Set(["plb_wc", "car_plinthe"]));
    expect(codes(merged.works)).toEqual(["plb_evier", "car_sol"]);
    expect(codes(searchWorks(merged, "toilettes"))).toEqual(["car_sol"]);
  });

  it("ne refait rien pour un seul métier entier, et supporte l'absence de métier", () => {
    const alone = parts.slice(0, 1);
    expect(mergeWorkIndexes(alone)).toBe(alone[0]);
    expect(codes(mergeWorkIndexes(alone, new Set(["plb_wc"])).works)).toEqual(["plb_evier"]);
    expect(searchWorks(mergeWorkIndexes([]), "wc")).toEqual([]);
  });
});
