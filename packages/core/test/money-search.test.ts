import { describe, expect, it } from "vitest";
import { matchesMoneyQuery } from "../src/money-search";

const row = {
  texts: ["Hélène Durand", "F-2026-0042", "Salle de bains à Antibes", null],
  amountsCents: [125_050],
};
const found = (query: string) => matchesMoneyQuery(row, query);

describe("recherche dans les devis et les factures", () => {
  it("trouve le client, le numéro et le chantier, sans accents ni majuscules", () => {
    for (const query of ["", "  ", "helene", "DURAND", "0042", "bains antibes", "durand antibes"]) {
      expect(found(query)).toBe(true);
    }
    expect(found("martin")).toBe(false);
    expect(found("durand cuisine")).toBe(false);
  });

  it("trouve le montant, écrit comme on veut", () => {
    for (const query of ["1250", "1 250", "1\u202f250,50 €", "1250.50", "1250,5", "durand 1250"]) {
      expect(found(query)).toBe(true);
    }
    expect(found("250,50")).toBe(false);
    expect(found("1251")).toBe(false);
  });

  it("trouve un avoir par son montant", () => {
    expect(matchesMoneyQuery({ texts: [], amountsCents: [-4_800] }, "48,00")).toBe(true);
  });
});
