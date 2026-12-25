import { describe, expect, it } from "vitest";
import {
  articlePicks,
  dropQuoteRow,
  frequentLines,
  guessLineType,
  insertQuoteLine,
  isQuantityFormula,
  lineTotalHtCents,
  moveQuoteLine,
  parseQuantity,
  parseQuickLine,
  quoteRows,
  suggestQuoteLines,
} from "../src";

// Lot F-377 : une ligne de devis tapée le plus vite possible, sans IA ni réseau.

describe("parseQuantity : quantité tapée comme un calcul", () => {
  it("surfaces, volumes et additions, au millième", () => {
    expect(parseQuantity("4,2 x 2,5")).toBe(10_500);
    expect(parseQuantity("4,20×2,50")).toBe(10_500);
    expect(parseQuantity("4.2*2.5")).toBe(10_500);
    expect(parseQuantity("2 + 3,5")).toBe(5_500);
    expect(parseQuantity("12 - 1,5")).toBe(10_500);
    expect(parseQuantity("(4,2 + 3) x 2,5")).toBe(18_000);
    expect(parseQuantity("4 x 2,5 + 3 x 2,5")).toBe(17_500);
    expect(parseQuantity("4,2 x 2,5 x 0,05")).toBe(525);
    expect(parseQuantity("10 / 4")).toBe(2_500);
    expect(parseQuantity("10 : 3")).toBe(3_333);
    // Sans erreur d'arrondi des nombres à virgule : 1,005 × 1 000 = 1 005.
    expect(parseQuantity("1,005 x 1000")).toBe(1_005_000);
  });

  it("refuse ce qui n'est pas un calcul lisible, ou un résultat nul ou négatif", () => {
    for (const bad of [
      "4 x",
      "x 4",
      "4 xx 2",
      "(4 + 2",
      "4 + 2)",
      "2 - 2",
      "2 - 3",
      "10 / 0",
      "-1",
      "- 4 + 5",
      "4 m x 2",
      "()",
      "1,2345 x 2",
    ])
      expect(parseQuantity(bad), bad).toBeNull();
  });

  it("un simple nombre n'est pas un calcul", () => {
    expect(isQuantityFormula("4,2")).toBe(false);
    expect(isQuantityFormula("1 234,5")).toBe(false);
    expect(isQuantityFormula("4,2 x 2,5")).toBe(true);
    expect(isQuantityFormula("4 x")).toBe(false);
  });
});

describe("parseQuickLine : « 3 prises Legrand à 22,50 € »", () => {
  const read = (text: string) => {
    const l = parseQuickLine(text);
    return l ? [l.quantityMilli, l.unit, l.designation, l.unitPriceHtCents, l.type] : null;
  };

  it("quantité devant, prix derrière", () => {
    expect(read("3 prises Legrand Céliane à 22,50 €")).toEqual([
      3000,
      "u",
      "Prises Legrand Céliane",
      2250,
      "materiel",
    ]);
    expect(read("3 prises Legrand Céliane 22,50€")).toEqual([
      3000,
      "u",
      "Prises Legrand Céliane",
      2250,
      "materiel",
    ]);
    expect(read("1 forfait déplacement 45 euros")).toEqual([
      1000,
      "forfait",
      "Déplacement",
      4500,
      "autre",
    ]);
  });

  it("quantité et unité derrière la désignation", () => {
    expect(read("Pose carrelage 25 m² à 45 €")).toEqual([
      25_000,
      "m2",
      "Pose carrelage",
      4500,
      "main_oeuvre",
    ]);
    expect(read("Pose carrelage 25m2 45 € HT")).toEqual([
      25_000,
      "m2",
      "Pose carrelage",
      4500,
      "main_oeuvre",
    ]);
    expect(read("Plinthe chêne 12,5 ml à 9,90")).toEqual([
      12_500,
      "ml",
      "Plinthe chêne",
      990,
      "materiel",
    ]);
    expect(read("Prise Legrand x3 à 22,50 €")).toEqual([
      3000,
      "u",
      "Prise Legrand",
      2250,
      "materiel",
    ]);
  });

  it("heures, jours et prix à l'unité", () => {
    expect(read("3 h de pose à 55 €")).toEqual([3000, "h", "Pose", 5500, "main_oeuvre"]);
    expect(read("3 heures de main d'œuvre à 55 euros de l'heure")).toEqual([
      3000,
      "h",
      "Main d'œuvre",
      5500,
      "main_oeuvre",
    ]);
    expect(read("Peinture mate 32 m² à 28 €/m²")).toEqual([
      32_000,
      "m2",
      "Peinture mate",
      2800,
      "materiel",
    ]);
    // Une référence n'est pas une quantité : « RAL 9010 » reste dans la désignation.
    expect(read("Peinture RAL 9010 à 28 €/l")).toEqual([
      1000,
      "l",
      "Peinture RAL 9010",
      2800,
      "materiel",
    ]);
    expect(read("Location nacelle 2 jours à 180 €")).toEqual([
      2000,
      "jour",
      "Location nacelle",
      18_000,
      "autre",
    ]);
    expect(read("25 m² de carrelage 60x60 à 32,90 € le m²")).toEqual([
      25_000,
      "m2",
      "Carrelage 60x60",
      3290,
      "materiel",
    ]);
  });

  it("prix seul : une unité ; quantité seule : prix à donner", () => {
    expect(read("Mitigeur Grohe 129,90 €")).toEqual([
      1000,
      "u",
      "Mitigeur Grohe",
      12_990,
      "materiel",
    ]);
    expect(read("25 m² de carrelage")).toEqual([25_000, "m2", "Carrelage", null, "materiel"]);
    expect(read("1 200 € dépose baignoire")).toBeNull();
    expect(read("Dépose baignoire 1 200 €")).toEqual([
      1000,
      "forfait",
      "Dépose baignoire",
      120_000,
      "main_oeuvre",
    ]);
  });

  it("texte dicté au clavier : « 22 euros 50 », « trois prises », « sur 45 m² »", () => {
    expect(read("Trois prises Legrand à 22 euros 50")).toEqual([
      3000,
      "u",
      "Prises Legrand",
      2250,
      "materiel",
    ]);
    expect(read("une heure de dépose à 55€")).toEqual([1000, "h", "Dépose", 5500, "main_oeuvre"]);
    expect(read("Mitigeur Grohe 129€90")).toEqual([
      1000,
      "u",
      "Mitigeur Grohe",
      12_990,
      "materiel",
    ]);
    expect(read("2 couches de peinture sur 45 m² à 18 €")).toEqual([
      45_000,
      "m2",
      "2 couches de peinture",
      1800,
      "materiel",
    ]);
    // « Neuf » et « six » peuvent aussi commencer un nom : seuls, ils ne valent pas une ligne.
    expect(parseQuickLine("deux")).toBeNull();
  });

  it("une dimension n'est jamais prise pour une quantité", () => {
    for (const text of [
      "14 mm tube cuivre",
      "Tube cuivre 14 mm",
      "Ballon 200 l",
      "Câble 3G2,5",
      "Carrelage 60x60",
      "2 x 1,5 mm²",
      "Radiateur 1500 W",
      "Plaque BA13",
      "Porte 83 cm",
    ])
      expect(parseQuickLine(text), text).toBeNull();
    expect(read("Tube cuivre 14 mm 12,50 €")).toEqual([
      1000,
      "u",
      "Tube cuivre 14 mm",
      1250,
      "materiel",
    ]);
    expect(read("Ballon 200 l à 450 €")).toEqual([1000, "u", "Ballon 200 l", 45_000, "materiel"]);
  });

  it("ne devine ni un prix TTC, ni une ligne sans désignation, ni un simple mot", () => {
    for (const text of ["", "3", "3 u", "22,50 €", "Prise", "Prise à 22,50 € TTC", "à 22,50 €"])
      expect(parseQuickLine(text), text).toBeNull();
  });

  it("les montants suivent le calcul du devis", () => {
    const l = parseQuickLine("Plinthe chêne 12,5 ml à 9,90 €");
    expect(l && lineTotalHtCents(l.quantityMilli, l.unitPriceHtCents ?? 0)).toBe(12_375);
  });
});

describe("guessLineType : type proposé d'après la désignation", () => {
  it("travail, fourniture ou autre", () => {
    expect(guessLineType("Pose du carrelage")).toBe("main_oeuvre");
    expect(guessLineType("Dépose de l'ancien carrelage")).toBe("main_oeuvre");
    expect(guessLineType("main d'œuvre")).toBe("main_oeuvre");
    expect(guessLineType("Raccordement du chauffe-eau")).toBe("main_oeuvre");
    expect(guessLineType("Déplacement")).toBe("autre");
    expect(guessLineType("Évacuation des gravats")).toBe("autre");
    expect(guessLineType("Fourniture et pose d'un WC")).toBe("materiel");
    expect(guessLineType("Chauffe-eau 200 l")).toBe("materiel");
    expect(guessLineType("Poseidon mitigeur")).toBe("materiel");
    expect(guessLineType("")).toBeNull();
  });
});

describe("frequentLines : « Mes articles », les plus utilisés en haut", () => {
  const l = (designation: string, unitPriceHtCents: number) => ({ designation, unitPriceHtCents });
  const past = [
    { sentOn: "2026-11-02", lines: [l("Déplacement", 4500), l("Siphon PVC", 1250)] },
    { sentOn: "2026-12-01", lines: [l("déplacement", 5000), l("Mitigeur", 12_990)] },
    {
      sentOn: "2026-10-01",
      lines: [l("Déplacement", 4000), l("Siphon PVC", 1100), l("Siphon PVC", 1100)],
    },
  ];

  it("compte les devis, garde la dernière version, range par usage puis par date", () => {
    expect(frequentLines(past)).toEqual([
      { line: l("déplacement", 5000), count: 3, sentOn: "2026-12-01" },
      { line: l("Siphon PVC", 1250), count: 2, sentOn: "2026-11-02" },
      { line: l("Mitigeur", 12_990), count: 1, sentOn: "2026-12-01" },
    ]);
  });

  it("recherche sans accents ni majuscules, tous les mots, et nombre limité", () => {
    expect(frequentLines(past, { query: "DEPLA" }).map((f) => f.line.designation)).toEqual([
      "déplacement",
    ]);
    expect(frequentLines(past, { query: "pvc siph" })).toHaveLength(1);
    expect(frequentLines(past, { query: "absent" })).toEqual([]);
    expect(frequentLines(past, { max: 1 })).toHaveLength(1);
    expect(frequentLines([])).toEqual([]);
  });
});

describe("articlePicks : la liste de « Mes articles »", () => {
  const works = [
    { id: "w1", designation: "Pose de plinthe" },
    { id: "w2", designation: "Déplacement" },
    { id: "w3", designation: "Carrelage 60x60" },
  ];
  const past = [
    { sentOn: "2026-12-01", lines: [{ designation: "déplacement" }, { designation: "Siphon" }] },
    { sentOn: "2026-11-01", lines: [{ designation: "Déplacement" }] },
  ];
  const show = (query?: string) =>
    articlePicks({ works, past, query }).map((p) =>
      p.kind === "work"
        ? `b ${p.work.designation} ${p.count}`
        : `d ${p.line.designation} ${p.count}`,
    );

  it("les plus utilisés d'abord, l'ouvrage de la bibliothèque à la place de sa ligne", () => {
    expect(show()).toEqual([
      "b Déplacement 2",
      "d Siphon 1",
      "b Carrelage 60x60 0",
      "b Pose de plinthe 0",
    ]);
  });

  it("recherche dans les deux, sans accents ni pluriel", () => {
    expect(show("plinthes")).toEqual(["b Pose de plinthe 0"]);
    expect(show("deplacement")).toEqual(["b Déplacement 2"]);
    expect(show("absent")).toEqual([]);
  });
});

describe("suggestQuoteLines : propositions pendant la frappe", () => {
  const works = [{ designation: "Remplacement prise" }, { designation: "Prise de courant posée" }];
  const past = [
    { sentOn: "2026-12-01", lines: [{ designation: "Prise Legrand Céliane" }] },
    {
      sentOn: "2026-11-01",
      lines: [{ designation: "prise legrand celiane" }, { designation: "Prise de courant posée" }],
    },
  ];
  const kinds = (text: string, max?: number) =>
    suggestQuoteLines(text, { works, past, max }).map((s) =>
      s.kind === "quick"
        ? `= ${s.line.designation}`
        : s.kind === "work"
          ? `b ${s.work.designation}`
          : `d ${s.line.designation} ${s.count}`,
    );

  it("bibliothèque d'abord, puis ses devis, sans doublon", () => {
    expect(kinds("prise")).toEqual([
      "b Prise de courant posée",
      "b Remplacement prise",
      "d Prise Legrand Céliane 2",
    ]);
  });

  it("la ligne comprise passe en premier et cherche avec sa seule désignation", () => {
    expect(kinds("3 prises Legrand à 22,50 €")).toEqual([
      "= Prises Legrand",
      "d Prise Legrand Céliane 2",
    ]);
  });

  it("rien avant deux lettres, ni sans correspondance ; nombre limité", () => {
    expect(kinds("p")).toEqual([]);
    expect(kinds("zinguerie")).toEqual([]);
    expect(kinds("prise", 1)).toEqual(["b Prise de courant posée"]);
  });
});

describe("ranger les lignes d'un devis", () => {
  const rows = [
    { id: "a", section: "Salle de bains" },
    { id: "b", section: "Salle de bains" },
    { id: "c", section: "Cuisine" },
    { id: "d" },
  ];
  const ids = (lines: readonly { id: string }[]) => lines.map((r) => r.id).join("");

  it("échange deux lignes d'une même partie", () => {
    expect(ids(moveQuoteLine(rows, 0, 1))).toBe("bacd");
    expect(ids(moveQuoteLine(rows, 1, -1))).toBe("bacd");
  });

  it("à la limite d'une partie, la ligne entre d'abord dans la partie voisine", () => {
    const down = moveQuoteLine(rows, 1, 1);
    expect(ids(down)).toBe("abcd");
    expect(down[1]?.section).toBe("Cuisine");
    const up = moveQuoteLine(rows, 3, -1);
    expect(up[3]?.section).toBe("Cuisine");
    const out = moveQuoteLine(rows, 2, 1);
    expect(out[2]?.section).toBeUndefined();
  });

  it("au bout du devis, rien ne bouge", () => {
    expect(moveQuoteLine(rows, 0, -1)).toEqual(rows);
    expect(moveQuoteLine(rows, 3, 1)).toEqual(rows);
  });

  it("une ligne neuve se place à la fin de sa partie, sinon à la fin du devis", () => {
    expect(ids(insertQuoteLine(rows, { id: "x", section: " Salle de bains " }))).toBe("abxcd");
    expect(ids(insertQuoteLine(rows, { id: "x", section: "Entrée" }))).toBe("abcdx");
    expect(ids(insertQuoteLine(rows, { id: "x" }))).toBe("abcdx");
  });
});

describe("ranger en glissant une ligne", () => {
  const lines: { id: string; section?: string }[] = [
    { id: "a", section: "Salle de bains" },
    { id: "b", section: "Salle de bains" },
    { id: "c", section: "Cuisine" },
    { id: "d" },
  ];
  const rows = (list: typeof lines) =>
    quoteRows(list).map((r) =>
      r.kind === "section" ? `[${r.title ?? "-"}]` : (list[r.index]?.id ?? "?"),
    );
  const drop = (from: number, to: number, list = lines) => rows(dropQuoteRow(list, from, to));

  it("un titre par partie, une rangée sans titre pour les lignes hors partie", () => {
    expect(rows(lines)).toEqual(["[Salle de bains]", "a", "b", "[Cuisine]", "c", "[-]", "d"]);
    expect(rows([{ id: "x" }, { id: "y" }])).toEqual(["x", "y"]);
    expect(rows([{ id: "x" }, { id: "y", section: "Cuisine" }])).toEqual(["x", "[Cuisine]", "y"]);
    expect(rows([])).toEqual([]);
  });

  it("dans sa partie : l'ordre change, rien d'autre", () => {
    expect(drop(1, 2)).toEqual(["[Salle de bains]", "b", "a", "[Cuisine]", "c", "[-]", "d"]);
    expect(dropQuoteRow(lines, 1, 2)[1]).toBe(lines[0]);
  });

  it("sous un autre titre : la ligne prend cette partie", () => {
    expect(drop(1, 3)).toEqual(["[Salle de bains]", "b", "[Cuisine]", "a", "c", "[-]", "d"]);
    expect(drop(6, 1)).toEqual(["[Salle de bains]", "d", "a", "b", "[Cuisine]", "c"]);
    expect(drop(1, 6)).toEqual(["[Salle de bains]", "b", "[Cuisine]", "c", "[-]", "d", "a"]);
  });

  it("au-dessus du premier titre : la ligne sort des parties", () => {
    expect(drop(4, 0)).toEqual(["c", "[Salle de bains]", "a", "b", "[-]", "d"]);
  });

  it("une partie vidée disparaît, un titre ne se déplace pas", () => {
    expect(drop(4, 1)).toEqual(["[Salle de bains]", "c", "a", "b", "[-]", "d"]);
    expect(dropQuoteRow(lines, 0, 3)).toEqual(lines);
    expect(dropQuoteRow(lines, 2, 2)).toEqual(lines);
    expect(drop(1, 99)).toEqual(["[Salle de bains]", "b", "[Cuisine]", "c", "[-]", "d", "a"]);
  });
});
