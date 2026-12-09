import { describe, expect, it } from "vitest";
import {
  DISPUTE_CATEGORIES,
  DISPUTE_DESCRIPTION_LIMITS,
  greetByFirstName,
  reportSuspendsChantier,
} from "../src/dispute";

describe("signalement d'un problème (F-42)", () => {
  it("catégories de la spec", () => {
    expect(DISPUTE_CATEGORIES).toEqual(["retard", "malfacon", "comportement", "paiement", "autre"]);
    expect(DISPUTE_DESCRIPTION_LIMITS).toEqual({ min: 20, max: 2000 });
  });

  it("chantier actif : passage en litige ; chantier clôturé ou annulé : ticket seul", () => {
    for (const status of [
      "rdv_planifie",
      "devis_signe",
      "en_cours",
      "reserves_a_lever",
      "receptionne",
    ] as const) {
      expect(reportSuspendsChantier(status)).toBe(true);
    }
    for (const status of ["cloture", "annule", "en_litige", "devis_refuse"] as const) {
      expect(reportSuspendsChantier(status)).toBe(false);
    }
  });
});

describe("réponse type adressée par le prénom (F-267)", () => {
  it("« Bonjour, » devient « Bonjour Nolwenn, »", () => {
    expect(greetByFirstName("Bonjour,\n\nMerci.", "Nolwenn")).toBe("Bonjour Nolwenn,\n\nMerci.");
    expect(greetByFirstName("Bonjour,\n\nMerci.", "  Karim ")).toBe("Bonjour Karim,\n\nMerci.");
  });

  it("sans prénom ou sans « Bonjour, » en tête : texte inchangé", () => {
    expect(greetByFirstName("Bonjour,\n\nMerci.", null)).toBe("Bonjour,\n\nMerci.");
    expect(greetByFirstName("Bonjour,\n\nMerci.", " ")).toBe("Bonjour,\n\nMerci.");
    expect(greetByFirstName("Merci. Bonjour,", "Nolwenn")).toBe("Merci. Bonjour,");
  });
});
