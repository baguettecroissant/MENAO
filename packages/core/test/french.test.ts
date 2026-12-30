import { describe, expect, it } from "vitest";
import {
  aLieu,
  deLieu,
  deMot,
  firstOfMonth,
  frenchSpacing,
  queMot,
  startsWithVowelSound,
} from "../src/french";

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

describe("premier du mois", () => {
  it.each([
    ["1 janvier 2027", "1er janvier 2027"],
    ["vendredi 1 janvier", "vendredi 1er janvier"],
    ["ven. 1 janv.", "ven. 1er janv."],
    ["1 août", "1er août"],
    ["11 janvier", "11 janvier"],
    ["21 mars – 1 avr.", "21 mars – 1er avr."],
    ["1 demande", "1 demande"],
  ])("%s → %s", (text, expected) => {
    expect(firstOfMonth(text)).toBe(expected);
  });
});

describe("espaces insécables", () => {
  const shown = (text: string) => frenchSpacing(text).replace(/\u00a0/g, "_");

  it("la ponctuation double reste avec le mot qui la précède", () => {
    expect(shown("Un nouveau projet ?")).toBe("Un nouveau projet_?");
    expect(shown("À savoir : « Oui »")).toBe("À savoir_: «_Oui_»");
  });

  it("les montants et les pourcentages ne se coupent pas", () => {
    expect(shown("1 240 € soit 20 %")).toBe("1_240_€ soit 20_%");
    expect(shown("12 345 678 €")).toBe("12_345_678_€");
  });

  it("une heure ne se coupe pas", () => {
    expect(shown("Point P à 7 h 30, puis de 8 h à 12 h.")).toBe(
      "Point P à 7_h_30, puis de 8_h à 12_h.",
    );
    expect(shown("2 heures de route, 3 hommes")).toBe("2 heures de route, 3 hommes");
  });

  it("un numéro de téléphone et une phrase simple restent tels quels", () => {
    expect(shown("06 12 34 56 78")).toBe("06 12 34 56 78");
    expect(shown("Votre client est prévenu.")).toBe("Votre client est prévenu.");
  });
});
