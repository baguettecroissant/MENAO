import { describe, expect, it } from "vitest";
import { defaultFinishes, finishGroups, sharedValue } from "../src";

// F-402 : les revêtements d'un logement fictif, réglés par groupes de pièces.
const room = (name: string, wet = false, state = "proposed") => ({
  id: name,
  finishes: defaultFinishes({ name, wet, habitable: name !== "Garage" }),
  state,
});

describe("finishGroups", () => {
  it("chambres, pièces de vie, bain et WC : quatre choix au lieu de sept", () => {
    const rooms = [
      room("Entrée"),
      room("Séjour"),
      room("Chambre 1"),
      room("WC", true),
      room("Chambre 2"),
      room("Salle de bains", true),
      room("Cuisine"),
    ];
    // Le WC et le bain n'ont pas la même hauteur de faïence.
    expect(finishGroups(rooms)).toEqual([
      ["Entrée", "Séjour", "Cuisine"],
      ["Chambre 1", "Chambre 2"],
      ["WC"],
      ["Salle de bains"],
    ]);
  });

  it("une pièce sans revêtement reste à part ; rien sans pièce", () => {
    expect(finishGroups([room("Garage"), room("Séjour")])).toEqual([["Garage"], ["Séjour"]]);
    expect(finishGroups([])).toEqual([]);
  });

  it("lu sur le plan et proposé ne se mélangent pas ; les sols à choisir passent devant", () => {
    const rooms = [
      room("Séjour", false, "read"),
      room("Entrée"),
      room("Cuisine", false, "toChoose"),
      room("Hall", false, "read"),
    ];
    expect(finishGroups(rooms, "toChoose")).toEqual([["Cuisine"], ["Séjour", "Hall"], ["Entrée"]]);
  });
});

describe("sharedValue", () => {
  it("la valeur commune, ou rien dès qu'une pièce diffère", () => {
    expect(sharedValue(["parquet", "parquet"])).toBe("parquet");
    expect(sharedValue(["parquet", "carrelage"])).toBeNull();
    expect(sharedValue([])).toBeNull();
  });
});
