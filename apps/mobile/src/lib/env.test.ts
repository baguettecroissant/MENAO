import { describe, expect, it } from "vitest";
import { siteLinks, sitePage } from "./env";

describe("pages du site ouvertes depuis l'application (F-442)", () => {
  it("demande toujours la version sans menu ni lien vers les formules", () => {
    const { terms, privacy, proTerms, proPrivacy, faq, guarantees, trades, contact } = siteLinks;
    for (const url of [terms, privacy, proTerms, proPrivacy, faq, guarantees, trades, contact]) {
      expect(url).toMatch(/^https?:\/\/[^?]+\?appli=1$/);
    }
  });

  it("garde les paramètres et l'ancre de l'adresse", () => {
    expect(sitePage("/contact?sujet=litige#formulaire")).toMatch(
      /\/contact\?sujet=litige&appli=1#formulaire$/,
    );
  });
});
