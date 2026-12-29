import { describe, expect, it } from "vitest";
import { proTabs } from "./pro-tabs";

describe("proTabs", () => {
  it("donne au patron l'accueil, l'agenda, les chantiers et l'argent", () => {
    const patron = ["index", "agenda", "nouveau", "chantiers", "argent"];
    expect(proTabs("patron")).toEqual(patron);
    expect(proTabs(undefined)).toEqual(patron);
    expect(proTabs(null)).toEqual(patron);
  });

  it("donne les demandes au chef d'équipe, à la place de l'argent", () => {
    expect(proTabs("chef")).toEqual(["index", "agenda", "nouveau", "chantiers", "demandes"]);
  });

  it("donne les messages à l'ouvrier", () => {
    expect(proTabs("ouvrier")).toEqual(["index", "agenda", "nouveau", "chantiers", "messages"]);
  });
});
