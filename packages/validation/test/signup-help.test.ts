import { describe, expect, it } from "vitest";
import { callListSchema } from "../src/signup-help";

const stalled = (keys: string[]) => ({
  visio: null,
  calendrier: {},
  demandes: [],
  rappels: [],
  bloques: [
    {
      artisan_id: "a1",
      nom: "Atelier Exemple",
      etapes: keys.map((key) => ({ key, done: false })),
      attestations: [],
      stripe: false,
      refuses: [],
      notes: [],
      depuis: "2027-01-04T09:00:00Z",
      relances: 0,
    },
  ],
  regles: 0,
});
const stepsOf = (keys: string[]) =>
  callListSchema.parse(stalled(keys)).stalled[0]?.facts.steps.map((s) => [s.key, s.done]);

describe("étapes de la page « À appeler »", () => {
  it("place « Les formules » avant la charte, comme sur l'écran de l'artisan (F-503)", () => {
    expect(stepsOf(["charte", "identite", "profil", "formule"])).toEqual([
      ["tarifs", true],
      ["charte", false],
      ["identite", false],
      ["profil", false],
      ["formule", false],
    ]);
  });

  it("n'ajoute rien quand la formule n'est pas dans le parcours (paiements fermés)", () => {
    expect(stepsOf(["charte", "identite"])).toEqual([
      ["charte", false],
      ["identite", false],
    ]);
  });

  it("écarte une étape inconnue", () => {
    expect(stepsOf(["autre", "charte"])).toEqual([["charte", false]]);
  });
});
