import { describe, expect, it } from "vitest";
import { aLieu, deLieu, deMot, queMot, startsWithVowelSound } from "../src/french";

describe("élision devant un nom (F-266)", () => {
  it.each([
    ["Anthony", "d'Anthony"],
    ["Antibes", "d'Antibes"],
    ["Élodie", "d'Élodie"],
    ["Inès", "d'Inès"],
    ["octobre", "d'octobre"],
    ["août", "d'août"],
    ["Hugo", "d'Hugo"],
    ["Yves", "d'Yves"],
    ["Ludovic", "de Ludovic"],
    ["Nice", "de Nice"],
    ["Yann", "de Yann"],
    ["Hautes-Alpes", "de Hautes-Alpes"],
    ["1 200 €", "de 1 200 €"],
    ["« Avril »", "de « Avril »"],
    ["  Anthony ", "d'Anthony"],
  ])("de + %s → %s", (word, expected) => {
    expect(deMot(word)).toBe(expected);
  });

  it("que s'élide aussi", () => {
    expect(queMot("Inès")).toBe("qu'Inès");
    expect(queMot("Ludovic")).toBe("que Ludovic");
  });

  it("un mot vide ne s'élide pas", () => {
    expect(startsWithVowelSound("")).toBe(false);
  });
});

describe("noms de lieux", () => {
  it.each([
    ["Antibes", "d'Antibes", "à Antibes"],
    ["Nice", "de Nice", "à Nice"],
    ["Le Cannet", "du Cannet", "au Cannet"],
    ["Les Adrets-de-l'Estérel", "des Adrets-de-l'Estérel", "aux Adrets-de-l'Estérel"],
    ["La Gaude", "de La Gaude", "à La Gaude"],
    ["Èze", "d'Èze", "à Èze"],
  ])("%s → %s, %s", (place, de, a) => {
    expect(deLieu(place)).toBe(de);
    expect(aLieu(place)).toBe(a);
  });
});
