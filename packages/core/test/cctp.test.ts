import { describe, expect, it } from "vitest";
import {
  articleFamily,
  cctpArticles,
  cctpForPosts,
  cctpReminders,
  linesFromItems,
  searchCctp,
} from "../src/cctp";

/** CCTP fictif, tel qu'un PDF d'architecte se lit : sommaire, en-têtes et pieds répétés. */
const page = (n: number, ...lines: string[]) =>
  [
    "Atelier Morel Architecture — Villa Les Agaves",
    ...lines,
    `C.C.T.P. — Indice A — Page ${n} / 7`,
  ].join("\n");
const PAGES = [
  page(1, "CAHIER DES CLAUSES TECHNIQUES PARTICULIERES", "Maison individuelle, Mougins"),
  page(
    2,
    "SOMMAIRE",
    "1 GENERALITES ................................ 3",
    "1.1 Objet du marché .......................... 3",
    "LOT 05 - CARRELAGE FAIENCE",
    "5.1 Ragréage du sol ............. 4",
    "5.2 Carrelage grès cérame ............. 4",
    "LOT 06 - PEINTURE",
    "6.1 Peinture des plafonds ............. 6",
  ),
  page(
    3,
    "1 GENERALITES",
    "1.1 Objet du marché",
    "Le présent document décrit les travaux de la villa.",
    "2.50 m de hauteur sous plafond dans toutes les pièces.",
    "1.2 Normes",
    "L'entreprise respecte les DTU en vigueur.",
  ),
  page(
    4,
    "LOT N° 05 : CARRELAGE - FAIENCE",
    "5.1 Ragréage du sol",
    "Ragréage autolissant P3, épaisseur 3 à 10 mm, y compris primaire d'accro-",
    "chage et ponçage du support.",
    "5.2 Carrelage grès cérame",
    "Fourniture et pose de carreaux 60 x 60 cm rectifiés, type Marazzi ou équivalent.",
    "L'entreprise prévoit :",
    "1. Le tri des carreaux",
    "2. Les coupes et chutes",
    "Pose collée, double encollage, joints de 2 mm, y compris découpes autour des",
  ),
  page(
    5,
    "huisseries et traitement des angles.",
    "La dépose de l'ancien revêtement est à la charge du lot 02.",
    "5.2.1 Local douche",
    "Étanchéité sous carrelage SPEC, relevés de 10 cm.",
    "5.3 Plinthes assorties",
    "Plinthes de 7 cm dans le même grès, joints alignés sur le sol.",
  ),
  page(
    6,
    "LOT N° 06 : PEINTURE",
    "6.1 Peinture des plafonds",
    "Impression puis deux couches de peinture mate, y compris rebouchage et ponçage.",
    "6.2 Peinture des murs",
    "Deux couches de peinture velours, classe A+.",
  ),
  page(7, "Fait à Mougins"),
];
const articles = cctpArticles(PAGES);
const of = (code: string) => {
  const found = articles.find((a) => a.code === code);
  if (!found) throw new Error(`article ${code} absent`);
  return found;
};

describe("articles d'un CCTP", () => {
  it("suit la numérotation, sans le sommaire ni les listes numérotées", () => {
    expect(articles.map((a) => a.code)).toEqual([
      "1",
      "1.1",
      "1.2",
      "5.1",
      "5.2",
      "5.2.1",
      "5.3",
      "6.1",
      "6.2",
    ]);
    expect(of("5.2")).toMatchObject({ title: "Carrelage grès cérame", page: 4 });
  });

  it("garde le lot de chaque article", () => {
    expect(of("1.2").lot).toBeNull();
    expect(of("5.3").lot).toBe("LOT N° 05 : CARRELAGE - FAIENCE");
    expect(of("6.1").lot).toBe("LOT N° 06 : PEINTURE");
  });

  it("recolle le texte d'une page à l'autre, sans en-tête ni pied de page", () => {
    const { text } = of("5.2");
    expect(text).toContain("découpes autour des huisseries et traitement des angles.");
    expect(text).toContain("1. Le tri des carreaux\n2. Les coupes et chutes");
    expect(text).not.toMatch(/Morel|Indice/);
    expect(of("5.1").text).toContain("primaire d'accrochage et ponçage");
  });

  it("recolle un mot coupé en fin de ligne, pas un mot composé", () => {
    const [article] = cctpArticles([
      "5.1 Pose\nLe carrelage est posé au mortier-\ncolle, sans car-\nrelage de réemploi.",
    ]);
    expect(article?.text).toBe(
      "Le carrelage est posé au mortier-colle, sans carrelage de réemploi.",
    );
  });

  it("ne prend pas une mesure pour un article", () => {
    expect(of("1.1").text).toContain("2.50 m de hauteur sous plafond");
  });

  it("lit les titres d'un document Word, numérotés ou non", () => {
    const word = cctpArticles(
      [
        "# LOT 03 PLÂTRERIE",
        "## Cloisons de distribution",
        "Cloisons 72/48.",
        "## Doublages",
        "Doublage 13+100.",
      ]
        .join("\n")
        .split("\f"),
    );
    expect(word).toEqual([
      {
        code: null,
        title: "Cloisons de distribution",
        page: 1,
        lot: "LOT 03 PLÂTRERIE",
        text: "Cloisons 72/48.",
      },
      {
        code: null,
        title: "Doublages",
        page: 1,
        lot: "LOT 03 PLÂTRERIE",
        text: "Doublage 13+100.",
      },
    ]);
  });

  it("garde un document sans titres page par page", () => {
    expect(cctpArticles(["Peinture mate partout.", "", "Parquet chêne à l'étage."])).toEqual([
      { code: null, title: "", page: 1, lot: null, text: "Peinture mate partout." },
      { code: null, title: "", page: 3, lot: null, text: "Parquet chêne à l'étage." },
    ]);
    expect(cctpArticles(["", " "])).toEqual([]);
  });

  it("reconnaît les titres en lettres et en chiffres romains", () => {
    const found = cctpArticles([
      "A - PRESCRIPTIONS GENERALES\nTexte.\nB - DESCRIPTION DES OUVRAGES\nIII - SOLS\nSols souples en lés.",
    ]);
    expect(found.map((a) => a.title)).toEqual([
      "PRESCRIPTIONS GENERALES",
      "DESCRIPTION DES OUVRAGES",
      "SOLS",
    ]);
  });
});

describe("article de chaque poste du DPGF", () => {
  const post = (
    id: string,
    code: string | null,
    designation: string,
    lot: string | null = null,
  ) => ({
    id,
    code,
    designation,
    lot,
  });

  it("prend l'article du même numéro quand il parle du même ouvrage", () => {
    const found = cctpForPosts(
      [post("a", "05.2", "Carrelage sol grès cérame 60 x 60, RDC", "LOT 05 CARRELAGE")],
      articles,
    );
    expect(articles[found.get("a")?.at ?? -1]?.code).toBe("5.2");
    expect(found.get("a")?.sure).toBe(true);
  });

  it("ne se fie pas à un numéro qui parle d'autre chose", () => {
    const found = cctpForPosts([post("a", "5.2", "Peinture velours des murs")], articles);
    expect(articles[found.get("a")?.at ?? -1]?.code).toBe("6.2");
    expect(found.get("a")?.sure).toBe(false);
  });

  it("retrouve l'ouvrage par son nom, dans son lot d'abord", () => {
    const found = cctpForPosts(
      [
        post("a", null, "Plinthes assorties au carrelage", "LOT 05 CARRELAGE"),
        post("b", "12", "Peinture des plafonds, 2 couches", "PEINTURE"),
      ],
      articles,
    );
    expect(articles[found.get("a")?.at ?? -1]?.code).toBe("5.3");
    expect(articles[found.get("b")?.at ?? -1]?.code).toBe("6.1");
  });

  it("retrouve un ouvrage cité dans le texte de l'article, sans être sûr", () => {
    const found = cctpForPosts(
      [
        post("a", "7.1", "Prise de courant 2P+T 16A", "LOT 07 ÉLECTRICITÉ"),
        post("b", "7.9", "Interphone vidéo de courant faible", "LOT 07 ÉLECTRICITÉ"),
      ],
      cctpArticles([
        "LOT 07 - ÉLECTRICITÉ\n7.1 Normes\nInstallation conforme à la norme NF C 15-100.\n7.2 Appareillage\nPrises de courant 2P+T 16 A et interrupteurs va-et-vient.",
      ]),
    );
    expect(found.get("a")).toEqual({ at: 1, sure: false });
    expect(found.has("b")).toBe(false);
  });

  it("ne dit rien quand aucun article ne correspond", () => {
    expect(cctpForPosts([post("a", null, "Portail coulissant motorisé")], articles).has("a")).toBe(
      false,
    );
  });

  it("range mille postes face à mille articles sans attendre", () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({
      code: `9.${i}`,
      title: `Ouvrage fictif ${i} en bois massif`,
      page: 1,
      lot: null,
      text: "Fourniture et pose, y compris réglages, fixations et nettoyage. ".repeat(12),
    }));
    const started = performance.now();
    const found = cctpForPosts(
      many.map((a, i) => post(String(i), a.code, a.title)),
      many,
    );
    expect(found.size).toBe(1000);
    expect(performance.now() - started).toBeLessThan(4000);
  });

  it("rend l'article avec ses sous-articles", () => {
    const at = articles.findIndex((a) => a.code === "5.2");
    expect(articleFamily(articles, at).map((a) => a.code)).toEqual(["5.2", "5.2.1"]);
  });
});

describe("à ne pas oublier dans le prix", () => {
  it("relève ce qui est compris, exclu et imposé", () => {
    expect(cctpReminders(of("5.2").text)).toEqual([
      {
        kind: "impose",
        text: "Fourniture et pose de carreaux 60 x 60 cm rectifiés, type Marazzi ou équivalent.",
      },
      {
        kind: "compris",
        text: "Pose collée, double encollage, joints de 2 mm, y compris découpes autour des huisseries et traitement des angles.",
      },
      {
        kind: "exclu",
        text: "La dépose de l'ancien revêtement est à la charge du lot 02.",
      },
    ]);
    expect(cctpReminders("Deux couches de peinture.")).toEqual([]);
    expect(cctpReminders("Évacuation non comprise.")).toEqual([
      { kind: "exclu", text: "Évacuation non comprise." },
    ]);
  });

  it("ne prend pas « à la charge de l'entreprise » pour une exclusion", () => {
    const kinds = (text: string) => cctpReminders(text).map((r) => r.kind);
    expect(kinds("Le nettoyage est à la charge de l'entreprise.")).toEqual(["compris"]);
    expect(kinds("Les percements sont à la charge du présent lot.")).toEqual(["compris"]);
    expect(kinds("Les percements sont à la charge du lot gros œuvre.")).toEqual(["exclu"]);
    expect(kinds("Peinture des murs, à l'exclusion des plafonds.")).toEqual(["exclu"]);
    expect(kinds("Teinte au choix de l'architecte.")).toEqual([]);
  });
});

describe("recherche dans le CCTP", () => {
  it("trouve par numéro d'article, puis par mots", () => {
    expect(searchCctp(articles, "5.2.1", 1).map((a) => a.code)).toEqual(["5.2.1"]);
    expect(searchCctp(articles, "étanchéité de la douche", 1).map((a) => a.code)).toEqual([
      "5.2.1",
    ]);
    expect(searchCctp(articles, "peinture", 5).map((a) => a.code)).toEqual(["6.1", "6.2"]);
    expect(searchCctp(articles, "ascenseur", 5)).toEqual([]);
  });
});

describe("lignes d'une page de PDF", () => {
  const item = (str: string, x: number, y: number, width = str.length * 5) => ({
    str,
    x,
    y,
    width,
    height: 10,
  });

  it("remet les mots dans l'ordre de lecture, une ligne par hauteur", () => {
    expect(
      linesFromItems([
        item("cérame", 95, 700.4),
        item("5.2", 50, 700),
        item("Carrelage grès", 72, 700, 20),
        item("Pose collée.", 50, 680),
      ]),
    ).toBe("5.2 Carrelage grès cérame\nPose collée.");
  });

  it("remet les tirets et les lettres liées que certains PDF codent autrement", () => {
    const at = { x: 60, y: 700, width: 100, height: 10 };
    expect(
      linesFromItems([{ ...at, str: "mortier\u00adcolle, \ufb01nition va\u2011et\u2010vient" }]),
    ).toBe("mortier-colle, finition va-et-vient");
  });

  it("ne coupe pas un mot écrit en plusieurs morceaux", () => {
    expect(linesFromItems([item("Carre", 50, 700, 25), item("lage", 75.2, 700, 20)])).toBe(
      "Carrelage",
    );
  });
});
