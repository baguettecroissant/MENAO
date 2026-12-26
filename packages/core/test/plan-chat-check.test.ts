import { describe, expect, it } from "vitest";
import { figuresOf, numbersIn, unsourcedFigures } from "../src/plan-chat-check";

describe("contrôle des chiffres d'une réponse", () => {
  it("lit les mesures, les montants et les durées", () => {
    expect(
      figuresOf("Comptez 172 m² de murs, 4 512,30 € HT et 18,5 h, soit 2 jours à deux.").map(
        (f) => f.value,
      ),
    ).toEqual([172, 4512.3, 18.5, 2]);
    expect(figuresOf("DTU 25.41, BA13, prise 16 A, NF C 15-100")).toEqual([]);
  });

  it("signale un chiffre qui ne vient de rien", () => {
    const known = numbersIn({ murs_m2: 163.53, total_centimes: 451_230, detail: "27 ml × 2,5" });
    expect(unsourcedFigures("163,5 m² de murs pour 4 512,30 € HT.", known)).toEqual([]);
    expect(unsourcedFigures("Environ 165 m² de murs, 27 ml de plinthes.", known)).toEqual([]);
    expect(unsourcedFigures("Prévoyez 5 200 € et 180 m².", known)).toEqual(["5 200 €", "180 m²"]);
  });

  it("laisse passer un petit nombre entier, pas un petit montant", () => {
    expect(unsourcedFigures("2 jours, 3 plaques", new Set())).toEqual([]);
    expect(unsourcedFigures("8 € le mètre", new Set())).toEqual(["8 €"]);
  });
});
