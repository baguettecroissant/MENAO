import { describe, expect, it } from "vitest";
import { proTabs } from "./pro-tabs";

describe("proTabs", () => {
  it("donne au patron l'accueil, les demandes, les chantiers et l'argent", () => {
    const patron = ["index", "demandes", "nouveau", "chantiers", "argent"];
    expect(proTabs("patron")).toEqual(patron);
    expect(proTabs(undefined)).toEqual(patron);
    expect(proTabs(null)).toEqual(patron);
  });

  it("donne l'agenda au chef d'équipe, à la place de l'argent", () => {
    expect(proTabs("chef")).toEqual(["index", "demandes", "nouveau", "chantiers", "agenda"]);
  });

  it("donne l'agenda et les messages à l'ouvrier", () => {
    expect(proTabs("ouvrier")).toEqual(["index", "chantiers", "nouveau", "agenda", "messages"]);
  });
});
