import { describe, expect, it } from "vitest";
import { isOwnExchange, showsInExchanges } from "../src/exchanges";

describe("mes échanges avec MENAO", () => {
  it("n'attribue jamais à la personne un texte écrit pour l'équipe", () => {
    for (const type of [
      "demande_sans_reponse",
      "reserves",
      "accompagnement",
      "particulier_a_verifier",
    ])
      expect(isOwnExchange(type)).toBe(false);
    for (const type of ["contact", "dossier_recherche", "litige", "avis", "suppression_compte"])
      expect(isOwnExchange(type)).toBe(true);
  });

  it("liste les dossiers de la personne, et la demande restée sans réponse", () => {
    expect(showsInExchanges("contact", false)).toBe(true);
    expect(showsInExchanges("demande_sans_reponse", false)).toBe(true);
  });

  it("montre un dossier interne seulement quand l'équipe y a répondu", () => {
    for (const type of ["reserves", "accompagnement", "particulier_a_verifier", "rappel_pro"]) {
      expect(showsInExchanges(type, false)).toBe(false);
      expect(showsInExchanges(type, true)).toBe(true);
    }
  });
});
