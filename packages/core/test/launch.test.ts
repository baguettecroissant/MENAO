import { describe, expect, it } from "vitest";
import { PAYMENTS_OPEN, REQUESTS_OPEN, SITE_OPEN, requestStepOpen } from "../src/launch";

// Décision du 23 novembre 2026 (ADR 0387) : vitrine ouverte, demandes et paiements fermés.
describe("ouverture progressive", () => {
  it("site ouvert, demandes de devis et paiements fermés jusqu'au lancement", () => {
    expect(SITE_OPEN).toBe(true);
    expect(REQUESTS_OPEN).toBe(false);
    expect(PAYMENTS_OPEN).toBe(false);
  });

  // F-271 (ADR 0467) : la saisie et les critères restent ouverts, l'envoi attend le lancement.
  it("sans accès complet : saisie et critères ouverts, artisans et envoi fermés", () => {
    expect(requestStepOpen("saisie", REQUESTS_OPEN)).toBe(true);
    expect(requestStepOpen("criteres", REQUESTS_OPEN)).toBe(true);
    expect(requestStepOpen("artisans", REQUESTS_OPEN)).toBe(false);
    expect(requestStepOpen("envoi", REQUESTS_OPEN)).toBe(false);
  });

  it("demandes ouvertes (lancement ou tests de bout en bout) : tout le parcours", () => {
    for (const step of ["saisie", "criteres", "artisans", "envoi"] as const) {
      expect(requestStepOpen(step, true)).toBe(true);
    }
  });
});
