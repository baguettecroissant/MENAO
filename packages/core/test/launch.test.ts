import { describe, expect, it } from "vitest";
import {
  DEFAULT_REQUESTS_OPENING,
  LAUNCH_DATE,
  PAYMENTS_OPEN,
  SITE_OPEN,
  daysUntilLaunch,
  openingDay,
  openingLabel,
  parseRequestsOpening,
  requestStepOpen,
} from "../src/launch";

// Décision du 23 novembre 2026 (ADR 0387) : vitrine ouverte, paiements fermés ; les demandes
// suivent la date de la base (ADR 0501).
describe("ouverture progressive", () => {
  it("site ouvert, paiements fermés jusqu'au lancement", () => {
    expect(SITE_OPEN).toBe(true);
    expect(PAYMENTS_OPEN).toBe(false);
  });

  // F-271 (ADR 0467) : la saisie et les critères restent ouverts, l'envoi attend l'ouverture.
  it("demandes fermées : saisie et critères ouverts, artisans et envoi fermés", () => {
    expect(requestStepOpen("saisie", false)).toBe(true);
    expect(requestStepOpen("criteres", false)).toBe(true);
    expect(requestStepOpen("artisans", false)).toBe(false);
    expect(requestStepOpen("envoi", false)).toBe(false);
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

// Lot 117 (ADR 0501) : une seule date, lue dans la base.
describe("ouverture des demandes", () => {
  it("lit la réponse de la base", () => {
    expect(
      parseRequestsOpening({ opens_at: "2027-04-01T00:00:00+02:00", open: false, sms: true }),
    ).toEqual({ opensAt: "2027-04-01T00:00:00+02:00", open: false, sms: true });
    expect(
      parseRequestsOpening({ opens_at: "2026-01-01T00:00:00+01:00", open: true, sms: false }),
    ).toEqual({ opensAt: "2026-01-01T00:00:00+01:00", open: true, sms: false });
  });

  it("réponse absente ou inattendue : fermé, code SMS demandé", () => {
    expect(parseRequestsOpening(null)).toEqual(DEFAULT_REQUESTS_OPENING);
    expect(parseRequestsOpening({ opens_at: "pas une date", open: "oui" })).toEqual({
      ...DEFAULT_REQUESTS_OPENING,
      open: false,
    });
  });

  it("écrit la date en toutes lettres, au jour de Paris", () => {
    expect(openingLabel("2027-04-01T00:00:00+02:00")).toBe("1er avril 2027");
    expect(openingLabel("2027-04-01T00:00:00+02:00", false)).toBe("1er avril");
    // 14 mai à 23 h UTC = 15 mai à Paris.
    expect(openingLabel("2027-05-14T23:00:00Z")).toBe("15 mai 2027");
    expect(openingDay("2027-03-31T22:00:00Z")).toBe("2027-04-01");
  });
});
