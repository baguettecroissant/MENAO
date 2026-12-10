import { describe, expect, it } from "vitest";
import {
  analysisHints,
  detectedCriteria,
  requestCompletion,
  type RequestCompletionInput,
} from "../src/request-review";

const empty: RequestCompletionInput = {
  tradeCode: null,
  villeCodeInsee: null,
  delayChosen: false,
  workTypeCount: 0,
  lieuType: null,
  surface: null,
  photoCount: 0,
};

describe("jauge « Demande complétée » (F-271)", () => {
  it("vide : 0 %", () => {
    expect(requestCompletion(empty)).toEqual({ done: 0, total: 7, percent: 0 });
  });

  it("métier, ville, travaux et lieu : 4 sur 7, arrondi à 57 %", () => {
    expect(
      requestCompletion({
        ...empty,
        tradeCode: "plombier",
        villeCodeInsee: "06088",
        workTypeCount: 2,
        lieuType: "appartement",
      }),
    ).toEqual({ done: 4, total: 7, percent: 57 });
  });

  it("tout renseigné : 100 %", () => {
    expect(
      requestCompletion({
        tradeCode: "plombier",
        villeCodeInsee: "06088",
        delayChosen: true,
        workTypeCount: 1,
        lieuType: "maison",
        surface: "moins_10",
        photoCount: 3,
      }).percent,
    ).toBe(100);
  });
});

describe("badges « Détecté » (F-271)", () => {
  const hints = analysisHints({ metier: "plombier", ville: "Cagnes sur Mer", code_postal: null });

  it("lit le relevé de l'analyse, même incomplet ou absent", () => {
    expect(hints).toEqual({ trade: "plombier", city: "Cagnes sur Mer", postcode: null });
    expect(analysisHints(null)).toEqual({ trade: null, city: null, postcode: null });
    expect(analysisHints({ metier: 3, ville: "  " })).toEqual({
      trade: null,
      city: null,
      postcode: null,
    });
  });

  it("métier et ville tels que l'analyse les a trouvés (accents et tirets ignorés)", () => {
    expect(
      detectedCriteria(hints, {
        tradeCode: "plombier",
        villeNom: "Cagnes-sur-Mer",
        codePostal: "06800",
      }),
    ).toEqual({ trade: true, city: true });
  });

  it("métier changé par le particulier, ville reprise de son logement : pas de badge", () => {
    expect(
      detectedCriteria(analysisHints({ metier: "plombier", ville: null }), {
        tradeCode: "carreleur",
        villeNom: "Nice",
        codePostal: "06000",
      }),
    ).toEqual({ trade: false, city: false });
  });

  it("ville reconnue par son code postal", () => {
    expect(
      detectedCriteria(analysisHints({ ville: "Nice centre", code_postal: "06000" }), {
        tradeCode: null,
        villeNom: "Nice",
        codePostal: "06000",
      }).city,
    ).toBe(true);
  });
});
