import { describe, expect, it } from "vitest";
import {
  LAUNCH_DATE,
  PAYMENTS_OPEN,
  REQUESTS_OPEN,
  SITE_OPEN,
  daysUntilLaunch,
  requestStepOpen,
} from "../src/launch";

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

describe("daysUntilLaunch", () => {
  it("compte les jours du calendrier français jusqu'au 1er avril 2027", () => {
    expect(LAUNCH_DATE).toBe("2027-04-01");
    expect(daysUntilLaunch(new Date("2026-12-13T09:00:00Z"))).toBe(109);
    expect(daysUntilLaunch(new Date("2027-03-31T12:00:00Z"))).toBe(1);
  });

  it("suit l'heure de Paris, pas celle du serveur", () => {
    // 31 mars à 23 h 30 UTC = 1er avril 1 h 30 à Paris (heure d'été) : c'est le jour J.
    expect(daysUntilLaunch(new Date("2027-03-31T23:30:00Z"))).toBe(0);
    // 31 décembre à 23 h 30 UTC = 1er janvier 0 h 30 à Paris.
    expect(daysUntilLaunch(new Date("2026-12-31T23:30:00Z"))).toBe(90);
  });

  it("ne devient jamais négatif après l'ouverture", () => {
    expect(daysUntilLaunch(new Date("2027-04-01T08:00:00Z"))).toBe(0);
    expect(daysUntilLaunch(new Date("2027-06-01T08:00:00Z"))).toBe(0);
  });
});
