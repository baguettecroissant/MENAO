import { describe, expect, it } from "vitest";
import { businessCardInfo, cardPhone } from "./business-card";

describe("carte de visite de l'artisan", () => {
  it("téléphone français lisible, autres numéros tels quels", () => {
    expect(cardPhone("+33612345678")).toBe("06 12 34 56 78");
    expect(cardPhone("+41 21 123 45 67")).toBe("+41 21 123 45 67");
    expect(cardPhone("  ")).toBeNull();
    expect(cardPhone(null)).toBeNull();
    expect(cardPhone(undefined)).toBeNull();
  });

  it("lignes de la carte : une donnée absente n'a pas de ligne", () => {
    expect(
      businessCardInfo({
        name: "Alex Martin",
        company: "Martin Rénovation",
        trade: "Plombier",
        phone: "+33612345678",
      }),
    ).toEqual({
      name: "Martin Rénovation",
      person: "Alex Martin",
      trade: "Plombier",
      phone: "06 12 34 56 78",
    });
    expect(businessCardInfo({ name: "Alex Martin", company: null, trade: null })).toEqual({
      name: "Alex Martin",
      person: null,
      trade: null,
      phone: null,
    });
    // Entreprise au nom de la personne : pas de doublon.
    expect(
      businessCardInfo({ name: "Alex Martin", company: "alex martin", trade: "" }).person,
    ).toBeNull();
  });
});
