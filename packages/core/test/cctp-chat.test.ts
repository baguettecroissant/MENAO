import { describe, expect, it } from "vitest";
import { cctpArticles, cctpForPosts, cctpWithoutPost, chatCctp } from "../src/index";

const PAGES = [
  "1 GÉNÉRALITÉS\nCe document décrit les travaux de la villa.",
  "LOT 03 - CARRELAGE FAÏENCE\n3.1 Prescriptions générales\nLa pose suit les règles de l'art.\n3.2 Carrelage grès cérame\nFourniture et pose de grès cérame 60 x 60.\n3.2.1 Support\nLe ragréage est compris dans le prix du mètre carré.",
  "3.3 Barres de seuil\nFourniture et pose de barres de seuil en laiton au droit de chaque porte.\nLOT 08 - PLOMBERIE\n8.1 Receveur de douche\nFourniture et pose d'un receveur extra-plat 90 x 90.",
];
const POSTS = [
  { id: "a", code: "3.2", designation: "Carrelage grès cérame 60x60", lot: "LOT 03 CARRELAGE" },
];

describe("ouvrages du cahier des charges sans poste au DPGF", () => {
  const articles = cctpArticles(PAGES);
  const alone = (posts: typeof POSTS) =>
    cctpWithoutPost(articles, cctpForPosts(posts, articles)).map((at) => articles[at]?.code);

  it("ne cite que les ouvrages oubliés des lots de l'artisan", () => {
    expect(alone(POSTS)).toEqual(["3.3"]);
  });

  it("ne dit rien quand aucun poste n'est retrouvé", () => {
    expect(alone([])).toEqual([]);
  });
});

describe("cahier des charges pour le chat", () => {
  const cctp = chatCctp([{ pages: PAGES, paged: true }], POSTS);

  it("donne le sommaire, la page et les ouvrages sans poste", () => {
    expect(cctp?.summary).toContain("— LOT 03 - CARRELAGE FAÏENCE");
    expect(cctp?.summary).toContain("3.2 Carrelage grès cérame, p. 2");
    expect(cctp?.summary).toMatch(/SANS POSTE AU DPGF[^\n]*\n3\.3 Barres de seuil$/);
    expect(cctp?.refs.get("a")).toBe("3.2, p. 2");
  });

  it("rend le texte exact de l'article d'un poste, avec ses sous-articles", () => {
    expect(cctp?.read([], "a")).toEqual([
      {
        article: "3.2 Carrelage grès cérame",
        lot: "LOT 03 - CARRELAGE FAÏENCE",
        page: 2,
        texte:
          "Fourniture et pose de grès cérame 60 x 60.\n3.2.1 Support\nLe ragréage est compris dans le prix du mètre carré.",
        a_ne_pas_oublier: [
          "compris dans le prix : Le ragréage est compris dans le prix du mètre carré.",
        ],
      },
    ]);
  });

  it("cherche par mots ou par numéro, sans doublon", () => {
    expect(cctp?.read(["receveur de douche", "8.1"], null).map((f) => f.article)).toEqual([
      "8.1 Receveur de douche",
    ]);
    expect(cctp?.read(["portail motorisé"], null)).toEqual([]);
  });

  it("ne donne pas de page pour un document Word, et dit quelle pièce", () => {
    const two = chatCctp(
      [
        { pages: ["## Portail\nFourniture d'un portail."], paged: false },
        { pages: PAGES, paged: true },
      ],
      POSTS,
    );
    expect(two?.read(["portail"], null)).toEqual([
      { article: "Portail", piece: 1, texte: "Fourniture d'un portail." },
    ]);
    expect(two?.read(["8.1"], null)[0]).toMatchObject({ piece: 2, page: 3 });
  });

  it("n'existe pas sans texte", () => {
    expect(chatCctp([], POSTS)).toBeNull();
    expect(chatCctp([{ pages: ["", " "], paged: true }], POSTS)).toBeNull();
  });
});
