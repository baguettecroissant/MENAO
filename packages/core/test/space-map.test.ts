import { describe, expect, it } from "vitest";
import {
  AGENT_SCREENS,
  spaceButton,
  spaceMapPlans,
  spaceMapText,
  spacePlace,
} from "../src/space-map";

describe("plan de l'espace artisan", () => {
  it("décrit chaque écran, avec ses adresses et un bouton court", () => {
    for (const key of AGENT_SCREENS) {
      const place = spacePlace(key);
      expect(place?.href, key).toMatch(/^\/(?:pro\/|compte)/);
      expect(place?.route === null || place?.route.startsWith("/"), key).toBe(true);
      expect(spaceButton(key)?.length, key).toBeLessThanOrEqual(32);
      // Absent de l'application : ni chemin, ni écran.
      if (place?.appli === null) expect(place.route, key).toBeNull();
    }
    expect(spacePlace("inconnu")).toBeUndefined();
    expect(spacePlace("toString")).toBeUndefined();
  });

  it("dit où mettre le logo, sur le site comme dans l'application", () => {
    const line = spaceMapText()
      .split("\n")
      .find((l) => l.startsWith("- logo :"));
    expect(line).toContain("Mon entreprise → « Logo de l'entreprise »");
    expect(line).toContain("Application : Mon entreprise → « Mon activité »");
    expect(line).toContain("patron");
  });

  it("plan commun : ni formule nommée, ni chemin vers un achat ; le site seul les ajoute", () => {
    const text = spaceMapText();
    expect(text).not.toMatch(/Premium|Ultimate|recharge|abonnement/);
    expect(text).not.toContain("- formule :");
    const plans = spaceMapPlans();
    expect(plans).toContain("- formule :");
    for (const key of AGENT_SCREENS) {
      const formule = spacePlace(key)?.formule;
      const line = plans.split("\n").find((l) => l.startsWith("- Ultimate :"));
      if (formule === "ultimate") expect(line, key).toContain(key);
    }
    expect(plans).toMatch(/- Premium et Ultimate : .*secretaire_brancher/);
  });
});
