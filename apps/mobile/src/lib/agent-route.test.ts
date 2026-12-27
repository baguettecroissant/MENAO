import { AGENT_SCREENS } from "@menao/core";
import { describe, expect, it } from "vitest";
import { agentRoute, chantierOnScreen } from "./agent-route";

const ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";

describe("écrans proposés par l'assistante", () => {
  it("ouvre l'écran de l'application, jamais le site ni la formule", () => {
    expect(agentRoute({ ecran: "chantier", id: ID })).toBe(`/pro-chantier/${ID}`);
    expect(agentRoute({ ecran: "preparer_devis", id: ID })).toBe(`/pro-chantier/${ID}/devis`);
    expect(agentRoute({ ecran: "appel", id: ID })).toBe(`/pro-secretaire-appel?id=${ID}`);
    expect(agentRoute({ ecran: "chantier" })).toBeNull();
    expect(AGENT_SCREENS.filter((ecran) => !agentRoute({ ecran }))).toEqual([
      "appels_offres",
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
