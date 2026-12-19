import { describe, expect, it } from "vitest";
import { sireneDisplayName } from "../src/sirene-name";

describe("noms du registre Sirene en casse normale (ADR 0510)", () => {
  it.each([
    ["ALSACE ALUMINIUM MIROITERIE", "Alsace Aluminium Miroiterie"],
    ["SAINT-LAURENT-DU-VAR", "Saint-Laurent-du-Var"],
    ["SOCIETE EUROPEENNE DE RENOVATION", "Societe Europeenne de Renovation"],
    ["CLIM'EXPRESS INST", "Clim'Express Inst"],
    ["AZUR ENERGIES D'AZUR", "Azur Energies d'Azur"],
    ["SARL M'BARKI MACONNERIE", "SARL M'Barki Maconnerie"],
    ["SMCR", "SMCR"],
    ["S.M.B PEINTURE", "S.M.B Peinture"],
    ["MT2R", "MT2R"],
    ["AGENCEMENT DECORATION HABITAT (ADH)", "Agencement Decoration Habitat (ADH)"],
    ["LA GAUDE", "La Gaude"],
    ["J & G CONCEPT", "J & G Concept"],
  ])("%s → %s", (input, expected) => {
    expect(sireneDisplayName(input)).toBe(expected);
  });

  it("laisse un nom déjà en casse normale et gère le vide", () => {
    expect(sireneDisplayName("Laugier Plomberie")).toBe("Laugier Plomberie");
    expect(sireneDisplayName(null)).toBe("");
    expect(sireneDisplayName("")).toBe("");
  });
});
