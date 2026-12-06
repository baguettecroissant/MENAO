import { describe, expect, it } from "vitest";
import { clientLogementSchema } from "../src";

describe("clientLogementSchema (Mon logement)", () => {
  it("valeurs d'un formulaire : vides → null, nombres lus", () => {
    const parsed = clientLogementSchema.parse({
      adresse: " 1 rue des Essais ",
      code_postal: "06000",
      ville_nom: "",
      type: "appartement",
      etage: "3",
      ascenseur: "true",
      surface_m2: "1 200",
      pieces: "",
      annee_construction: "1985",
      chauffage: "gaz_individuel",
      statut: "",
    });
    expect(parsed).toEqual({
      kind: "principale",
      adresse: "1 rue des Essais",
      code_postal: "06000",
      ville_nom: null,
      type: "appartement",
      etage: 3,
      ascenseur: true,
      surface_m2: 1200,
      pieces: null,
      annee_construction: 1985,
      chauffage: "gaz_individuel",
      statut: null,
    });
  });
  it("refuse un code postal, un étage ou un chauffage invalides", () => {
    expect(clientLogementSchema.safeParse({ code_postal: "6000" }).success).toBe(false);
    expect(clientLogementSchema.safeParse({ etage: "99" }).success).toBe(false);
    expect(clientLogementSchema.safeParse({ etage: "2,5" }).success).toBe(false);
    expect(clientLogementSchema.safeParse({ chauffage: "charbon" }).success).toBe(false);
  });
  it("tout est facultatif", () => {
    expect(clientLogementSchema.parse({}).type).toBeNull();
  });
});
