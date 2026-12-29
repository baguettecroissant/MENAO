import { describe, expect, it } from "vitest";
import { spokenNumbers } from "../src/index";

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
