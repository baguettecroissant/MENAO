import { describe, expect, it } from "vitest";
import { clientFromSearch, splitPersonName } from "../src/person-name";

describe("splitPersonName (F-377)", () => {
  it("sépare le prénom et le nom, avec leurs majuscules", () => {
    expect(splitPersonName("marie dupont")).toEqual({ firstName: "Marie", lastName: "Dupont" });
    expect(splitPersonName("  jean-luc   de la  tour ")).toEqual({
      firstName: "Jean-Luc",
      lastName: "de La Tour",
    });
    expect(splitPersonName("élise d'amico")).toEqual({ firstName: "Élise", lastName: "d'Amico" });
  });

  it("garde une saisie déjà soignée", () => {
    expect(splitPersonName("Marc de Vries")).toEqual({ firstName: "Marc", lastName: "de Vries" });
    expect(splitPersonName("SCI Les Pins")).toEqual({ firstName: "SCI", lastName: "Les Pins" });
  });

  it("un seul mot est un nom", () => {
    expect(splitPersonName("rossi")).toEqual({ firstName: "", lastName: "Rossi" });
    expect(splitPersonName("  ")).toEqual({ firstName: "", lastName: "" });
  });
});

describe("clientFromSearch (F-377)", () => {
  const empty = { firstName: "", lastName: "", companyName: "", phone: "", email: "" };

  it("un nom va à la personne, ou à l'entreprise", () => {
    expect(clientFromSearch("marie dupont", "particulier")).toEqual({
      ...empty,
      firstName: "Marie",
      lastName: "Dupont",
    });
    expect(clientFromSearch(" SCI Les Pins ", "pro")).toEqual({
      ...empty,
      companyName: "SCI Les Pins",
    });
    expect(clientFromSearch("  ", "particulier")).toEqual(empty);
  });

  it("un téléphone ou un e-mail va à sa place, un SIREN reste à la recherche", () => {
    expect(clientFromSearch("06 12 34 56 78", "particulier")).toEqual({
      ...empty,
      phone: "06 12 34 56 78",
    });
    expect(clientFromSearch("06 12 34 56 78", "pro").phone).toBe("06 12 34 56 78");
    expect(clientFromSearch("marie@exemple.test", "pro")).toEqual({
      ...empty,
      email: "marie@exemple.test",
    });
    expect(clientFromSearch("552 100 554", "pro")).toEqual(empty);
  });
});
