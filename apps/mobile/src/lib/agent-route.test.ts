import { AGENT_SCREENS } from "@menao/core";
import { describe, expect, it } from "vitest";
import { agentRoute, chantierOnScreen } from "./agent-route";

const ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";

describe("écrans proposés par l'assistante", () => {
  it("ouvre l'écran de l'application, jamais le site ni la formule", () => {
    expect(agentRoute({ ecran: "chantier", id: ID })).toBe(`/pro-chantier/${ID}`);
    expect(agentRoute({ ecran: "preparer_devis", id: ID })).toBe(`/pro-chantier/${ID}/devis`);
    expect(agentRoute({ ecran: "note_technique", id: ID })).toBe(`/pro-chantier/${ID}/note`);
    expect(agentRoute({ ecran: "appel", id: ID })).toBe(`/pro-secretaire-appel?id=${ID}`);
    expect(agentRoute({ ecran: "courrier", id: ID })).toBe(`/pro-courrier?id=${ID}`);
    expect(agentRoute({ ecran: "chantier" })).toBeNull();
    const way = { ecran: "itineraire" as const, id: ID, adresse: "3 rue du Modèle, 06800 Cagnes" };
    expect(agentRoute(way)).toBe(
      "https://maps.apple.com/?daddr=3%20rue%20du%20Mod%C3%A8le%2C%2006800%20Cagnes",
    );
    expect(agentRoute(way, "google")).toContain("https://www.google.com/maps/dir/?api=1&dest");
    expect(agentRoute({ ecran: "itineraire", id: ID })).toBeNull();
    expect(AGENT_SCREENS.filter((ecran) => !agentRoute({ ecran }))).toEqual([
      "appels_offres",
      "importer_ouvrages",
      "reprise",
      "formule",
    ]);
  });

  it("reconnaît le chantier affiché", () => {
    expect(chantierOnScreen(`/pro-chantier/${ID}/notes`)).toBe(ID);
    expect(chantierOnScreen(`/conversation/${ID}`)).toBe(ID);
    expect(chantierOnScreen(`/opportunite/${ID}`)).toBeUndefined();
    expect(chantierOnScreen("/pro")).toBeUndefined();
  });
});
