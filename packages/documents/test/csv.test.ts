import { describe, expect, it } from "vitest";
import { csvFile } from "../src/csv.ts";

describe("fichier CSV pour Excel en français (F-421)", () => {
  it("sépare par « ; », double les guillemets et garde les accents", () => {
    const file = csvFile([
      ["Désignation", "Quantité"],
      ['Tube 3/4" ; cuivre', "12,5"],
    ]);
    expect(file.charCodeAt(0)).toBe(0xfeff);
    expect(file.slice(1)).toBe('"Désignation";"Quantité"\r\n"Tube 3/4"" ; cuivre";"12,5"\r\n');
  });

  it("ne laisse pas un nom devenir une formule, ni un montant négatif devenir un texte", () => {
    const file = csvFile([["=1+1"], ["-A1"], ["-435,00"]]);
    expect(file.slice(1)).toBe('"\'=1+1"\r\n"\'-A1"\r\n"-435,00"\r\n');
  });
});
