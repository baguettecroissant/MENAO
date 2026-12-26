import { describe, expect, it } from "vitest";
import {
  articlePicks,
  dropQuoteRow,
  frequentLines,
  insertQuoteLine,
  isQuantityFormula,
  moveQuoteLine,
  parseQuantity,
  quoteRows,
  suggestQuoteLines,
  indexWorks,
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

  it("fraction derrière un entier, et jamais deux nombres collés", () => {
    expect(parseQuantity("1 1/2")).toBe(1_500);
    expect(parseQuantity("2\u00a01/4")).toBe(2_250);
    expect(isQuantityFormula("1 1/2")).toBe(true);
    expect(parseQuantity("1 200 x 2")).toBe(2_400_000);
    for (const bad of ["4 2,5", "2 3", "1 1/2 x 3", "4 x 2 5"])
      expect(parseQuantity(bad), bad).toBeNull();
  });

  it("un simple nombre n'est pas un calcul", () => {
    expect(isQuantityFormula("4,2")).toBe(false);
    expect(isQuantityFormula("1 234,5")).toBe(false);
    expect(isQuantityFormula("4,2 x 2,5")).toBe(true);
    expect(isQuantityFormula("4 x")).toBe(false);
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

  it("même nom, autre unité : deux articles ; aucun ouvrage ne disparaît", () => {
    const rates = [
      { id: "heure", designation: "Main d'œuvre", unit: "h" },
      { id: "jour", designation: "Main d'œuvre", unit: "jour" },
      { id: "a", designation: "Tube cuivre Ø 14", unit: "ml" },
      { id: "b", designation: "Tube cuivre 14", unit: "ml" },
    ];
    const used = [
      {
        sentOn: "2026-12-01",
        lines: [
          { designation: "Main d'œuvre", unit: "jour" },
          { designation: "Main d'œuvre", unit: "forfait" },
        ],
      },
    ];
    const ids = (query?: string) =>
      articlePicks({ works: rates, past: used, query }).map((p) =>
        p.kind === "work" ? p.work.id : `devis ${p.line.unit}`,
      );
    expect(ids()).toEqual(["jour", "devis forfait", "heure", "b", "a"]);
    expect(ids("main d'œuvre")).toEqual(["jour", "devis forfait", "heure"]);
    expect(
      suggestQuoteLines("main d'œuvre", { works: rates, past: used }).map((x) =>
        x.kind === "work" ? x.work.id : x.kind === "past" ? `devis ${x.line.unit}` : "dite",
      ),
    ).toEqual(["heure", "jour", "devis forfait"]);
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

describe("suggestQuoteLines : la bibliothèque MENAO complète ses propres articles (F-378)", () => {
  const menao = indexWorks([
    { designation: "Pose d'une prise 16 A encastrée", unit: "u", keywords: ["pc"] },
    { designation: "Remplacement d'une prise 16 A", unit: "u", keywords: ["changer prise"] },
    { designation: "Prise étanche en saillie", unit: "u", keywords: ["dehors"] },
    { designation: "Prise de sol", unit: "u", keywords: [] },
  ]);
  const works = ["Prise simple", "Prise double", "Prise triple", "Prise USB", "Prise TV"].map(
    (designation) => ({ designation, unit: "u" }),
  );
  const kinds = (text: string, mine = works) =>
    suggestQuoteLines(text, { works: mine, past: [], menao }).map((s) => s.kind);

  it("ses articles d'abord, deux places au moins pour MENAO", () => {
    expect(kinds("prise")).toEqual(["work", "work", "work", "menao", "menao"]);
    expect(kinds("prise", works.slice(0, 1))).toEqual(["work", "menao", "menao", "menao", "menao"]);
    expect(kinds("prise tv")).toEqual(["work"]);
  });

  it("comprend les mots du chantier, et n'affiche jamais deux fois le même article", () => {
    expect(kinds("pc", [])).toEqual(["menao"]);
    const same = [{ designation: "Prise de sol", unit: "u" }];
    expect(kinds("prise de sol", same)).toEqual(["work"]);
  });

  it("la ligne tapée d'un trait reste la première proposition", () => {
    expect(kinds("3 prises à 22,50 €", [])[0]).toBe("quick");
    expect(kinds("3 prises à 22,50 €", [])).toContain("menao");
  });
});
