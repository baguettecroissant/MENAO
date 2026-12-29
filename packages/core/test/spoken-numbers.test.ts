import { describe, expect, it } from "vitest";
import { spokenNumbers, spokenPrices } from "../src/index";

describe("nombres dits en français (F-458)", () => {
  it.each([
    ["douze cents euros", [1200]],
    ["mille deux cents", [1200]],
    ["deux mille cinq cent quatre-vingt-dix-neuf", [2599]],
    ["quatre-vingts euros", [80]],
    ["quatre-vingt-douze", [92]],
    ["soixante et onze", [71]],
    ["soixante-dix-sept", [77]],
    ["vingt et un", [21]],
    ["cent douze mètres", [112]],
    ["trois cent mille", [300_000]],
    ["un million deux cent mille", [1_200_000]],
    ["septante-deux", [72]],
    ["deux virgule cinq", [2.5]],
    ["zéro virgule zéro cinq", [0.05]],
    ["trois et demi", [3.5]],
    ["15 mille euros", [15_000]],
    ["1 500,50 €", [1500.5]],
    ["55€ de l'heure", [55]],
    ["un ou deux", [1, 2]],
    ["deux trois quatre", [2, 3, 4]],
    ["rien à dire", []],
  ] as const)("%s", (said, expected) => expect(spokenNumbers(said)).toEqual(expected));

  it("les centimes et les centimètres dits après l'unité", () => {
    expect(spokenNumbers("vingt-deux euros cinquante")).toContain(22.5);
    expect(spokenNumbers("22 euros 50 le mètre")).toContain(22.5);
    expect(spokenNumbers("un mur de deux mètres cinquante de haut")).toContain(2.5);
    expect(spokenNumbers("2m50 de haut")).toContain(2.5);
    expect(spokenNumbers("dix euros les trois cents")).toEqual([10, 300]);
  });

  it("une dictée entière", () => {
    const said =
      "Une fondation de 20 mètres par 0,80 et 0,40, le mètre cube à cent quatre-vingt-cinq euros, et trois jours à deux à 450 euros la journée.";
    expect(spokenNumbers(said)).toEqual(expect.arrayContaining([20, 0.8, 0.4, 185, 3, 450]));
  });
});

describe("prix dits (F-458)", () => {
  const prices = (said: string) => spokenPrices(said);

  it.each([
    ["deux mille cinq cents euros", 2500],
    ["deux mille cinq", 2500],
    ["mille deux", 1200],
    ["1 200 euros", 1200],
    ["1.200 €", 1200],
    ["1.200,50 €", 1200.5],
    ["2'500 euros", 2500],
    ["2k", 2000],
    ["2,5k", 2500],
    ["2,5 k€ la dépose", 2500],
    ["3k5", 3500],
    ["2 mille 500", 2500],
    ["15 mille euros", 15_000],
    ["65,50 € le m²", 65.5],
    ["65 euros et 50 centimes", 65.5],
    ["65 euros 50 centimes", 65.5],
    ["soixante-cinq euros cinquante", 65.5],
    ["soixante cinq cinquante le mètre", 65.5],
    ["22 50 du m²", 22.5],
    ["une centaine d'euros", 100],
    ["deux centaines d'euros", 200],
    ["le lot 3 200 euros", 200],
    ["la chambre 2 450 euros", 450],
    ["55 de l'heure", 55],
    ["55 l'heure", 55],
    ["joints à 15 pièce", 15],
    ["la faïence à 65 du mètre carré", 65],
    ["dépose 180 pose 450", 450],
    ["50 centimes le clou", 0.5],
    ["cent quatre-vingt-cinq euros le mètre cube", 185],
    ["1\u202f200\u00a0€ HT", 1200],
  ] as const)("%s", (said, expected) => expect(prices(said)).toContain(expected));

  it.each([
    ["une surface de 45 m²", 45],
    ["45 mètres carrés de faïence", 45],
    ["un mur de 2m50", 2.5],
    ["rappelle-le au 06 12 34 56 78", 12],
    ["rappelle-le au +33 6 12 34 56 78", 78],
    ["la visite est à 8 h 30", 30],
    ["Quoi de neuf depuis 8 h ?", 8],
    ["le 12 janvier 2027", 12],
    ["le 12 janvier 2027", 2027],
    ["à partir du 12/01/2027", 2027],
    ["au 06200 Nice", 6200],
    ["12 rue des Lilas", 12],
    ["1 200 euros la dépose", 200],
    ["une porte à poser", 1],
    ["20 pour cent d'acompte", 20],
    ["trois jours à deux", 3],
  ] as const)("%s : pas un prix de %d", (said, wrong) => expect(prices(said)).not.toContain(wrong));

  it("la quantité reste lue à côté du prix", () => {
    expect(spokenNumbers("20 heures à 55")).toEqual([20, 55]);
    expect(prices("20 heures à 55")).toEqual([55]);
    expect(prices("dix pour cent euros la dizaine")).toContain(100);
  });
});
