import { describe, expect, it } from "vitest";
import { companyInitials } from "../src";

describe("companyInitials", () => {
  it.each([
    ["Franchi & Fils", "FF"],
    ["Terrasses & Murets", "TM"],
    ["Plomberie des Oliviers", "PO"],
    ["L'Atelier du Bois", "AB"],
    ["Le Bon Enduit", "BE"],
    ["SARL Lenoir Plomberie", "LP"],
    ["Électricité de la Brague", "ÉB"],
    ["JF Plomberie", "JP"],
    ["Jean-Pierre Duval", "JD"],
  ])("%s → %s", (name, expected) => {
    expect(companyInitials(name)).toBe(expected);
  });

  it("garde les petits mots quand il ne reste rien d'autre", () => {
    expect(companyInitials("Les Façades")).toBe("LF");
    expect(companyInitials("Menao")).toBe("M");
    expect(companyInitials("&")).toBe("");
    expect(companyInitials("")).toBe("");
  });

  it("jusqu'à trois lettres pour une grande plaque", () => {
    expect(companyInitials("Compagnie Azur des Toits Niçois", 3)).toBe("CAT");
  });
});
