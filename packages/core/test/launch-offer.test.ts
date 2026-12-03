import { describe, expect, it } from "vitest";
import { launchSaving, parseLaunchOffer, strikePriceCents } from "../src";

describe("offre de lancement (F-233)", () => {
  it("lit l'offre renvoyée par la base", () => {
    expect(parseLaunchOffer({ active: true, places: 500, restantes: 412 })).toEqual({
      places: 500,
      remaining: 412,
      taken: 88,
    });
  });

  it("n'a pas d'offre quand elle est coupée, épuisée ou illisible", () => {
    expect(parseLaunchOffer({ active: false, places: 500, restantes: 412 })).toBeNull();
    expect(parseLaunchOffer({ active: true, places: 500, restantes: 0 })).toBeNull();
    expect(parseLaunchOffer({ active: true, places: 0, restantes: 0 })).toBeNull();
    expect(parseLaunchOffer(null)).toBeNull();
    expect(parseLaunchOffer("oui")).toBeNull();
  });

  it("ne dépasse jamais le nombre de places", () => {
    expect(parseLaunchOffer({ active: true, places: 500, restantes: 900 })?.remaining).toBe(500);
  });

  it("calcule la remise et l'économie par mois", () => {
    expect(launchSaving(15_000, 19_000)).toEqual({ percent: 21, savingCents: 4_000 });
    expect(launchSaving(35_000, 50_000)).toEqual({ percent: 30, savingCents: 15_000 });
    expect(launchSaving(95_000, 150_000)).toEqual({ percent: 37, savingCents: 55_000 });
    // À l'année : 350 € × 10 / 12 ramené au mois.
    expect(launchSaving(29_167, 50_000)).toEqual({ percent: 42, savingCents: 20_833 });
  });

  it("ne barre rien sans prix de référence plus élevé", () => {
    expect(launchSaving(15_000, null)).toBeNull();
    expect(launchSaving(15_000, 15_000)).toBeNull();
    expect(launchSaving(15_000, 12_000)).toBeNull();
    expect(launchSaving(0, 19_000)).toBeNull();
  });

  it("ne barre un prix que pendant l'offre", () => {
    const offer = { places: 500, remaining: 412, taken: 88 };
    expect(strikePriceCents(15_000, 19_000, offer)).toBe(19_000);
    expect(strikePriceCents(15_000, 19_000, null)).toBeNull();
    expect(strikePriceCents(15_000, null, offer)).toBeNull();
    expect(strikePriceCents(19_000, 19_000, offer)).toBeNull();
  });
});

describe("points d'une carte de formule (F-233)", () => {
  it("lit les points, leur début en gras et les fonctions absentes", async () => {
    const { planCardPoints } = await import("../src");
    expect(
      planCardPoints([
        { fort: "Rappels SMS", texte: "à vos clients · 100 par mois" },
        { texte: "Interlocuteur dédié" },
        { texte: "Manon, secrétaire au téléphone", absent: true },
        { fort: "  " },
        "texte",
        null,
      ]),
    ).toEqual([
      { strong: "Rappels SMS", text: "à vos clients · 100 par mois", absent: false },
      { strong: null, text: "Interlocuteur dédié", absent: false },
      { strong: null, text: "Manon, secrétaire au téléphone", absent: true },
    ]);
    expect(planCardPoints(null)).toEqual([]);
  });
});
