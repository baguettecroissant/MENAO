import { describe, expect, it } from "vitest";
import {
  chatLineToPlanWork,
  chatLinesForDpgf,
  chatLinesToPlanWorks,
  chatUnitKind,
  guessChatLot,
  type ChatMetreLine,
} from "../src/plan-chat-dpgf";

const line = (over: Partial<ChatMetreLine> = {}): ChatMetreLine => ({
  libelle: "Cloison 72/48",
  quantite: 17.75,
  unite: "m²",
  detail: "7,1 ml × 2,5 m",
  piece: "Chambre",
  ...over,
});

describe("« Ajouter au DPGF » depuis le chat (F-269, points 124 et P2-60)", () => {
  it("reconnaît les unités du métré", () => {
    expect(chatUnitKind("m²")).toBe("surface");
    expect(chatUnitKind("M2")).toBe("surface");
    expect(chatUnitKind("ml")).toBe("lineaire");
    expect(chatUnitKind("m.l.")).toBe("lineaire");
    expect(chatUnitKind("m³")).toBe("volume");
    expect(chatUnitKind("plaques")).toBe("nombre");
    expect(chatUnitKind("u")).toBe("nombre");
    expect(chatUnitKind("sacs de 25 kg")).toBeNull();
    expect(chatUnitKind("kg")).toBeNull();
  });

  it("transforme une ligne en ouvrage du relevé, quantité en millièmes", () => {
    expect(chatLineToPlanWork(line(), "plaquiste", "Calculé par MENAO")).toEqual({
      name: "Cloison 72/48",
      kind: "surface",
      quantityMilli: 17_750,
      detail: "7,1 ml × 2,5 m",
      trade: "plaquiste",
      room: "Chambre",
    });
    expect(
      chatLineToPlanWork(line({ detail: null, piece: null }), "plaquiste", "Calculé par MENAO"),
    ).toMatchObject({ detail: "Calculé par MENAO", room: null });
  });

  it("n'arrondit pas un nombre à la place de l'artisan, et écarte une mesure inconnue", () => {
    expect(chatLineToPlanWork(line({ unite: "u", quantite: 12.6 }), "plaquiste", "x")).toBeNull();
    expect(chatLineToPlanWork(line({ unite: "plaques", quantite: 13 }), "plaquiste", "x")).toEqual(
      expect.objectContaining({ kind: "nombre", quantityMilli: 13_000 }),
    );
    expect(chatLineToPlanWork(line({ unite: "rouleaux" }), "plaquiste", "x")).toBeNull();
    expect(chatLineToPlanWork(line({ quantite: 0 }), "plaquiste", "x")).toBeNull();
  });

  it("ne garde que les lignes choisies et reconnues, dans la limite du relevé", () => {
    const lines = [line(), line({ unite: "kg" }), line({ libelle: "Doublage", quantite: 9 })];
    expect(chatLinesForDpgf(lines)).toEqual([0, 2]);
    expect(chatLinesToPlanWorks(lines, [2, 1, 0, 0], "plaquiste", "x").map((w) => w.name)).toEqual([
      "Cloison 72/48",
      "Doublage",
    ]);
    expect(chatLinesToPlanWorks(lines, [0, 2], "plaquiste", "x", 199)).toHaveLength(1);
  });

  it("propose le lot du métier, sinon le premier lot hors démolition", () => {
    expect(guessChatLot(["Cloisons 72/48", "Plaques BA13"], ["peintre", "plaquiste"])).toBe(
      "plaquiste",
    );
    expect(guessChatLot(["Peinture des murs"], ["plaquiste", "peintre"])).toBe("peintre");
    expect(guessChatLot(["Métré"], ["demolition", "climaticien"])).toBe("climaticien");
    expect(guessChatLot(["Métré"], ["demolition"])).toBeNull();
  });
});
