import { describe, expect, it } from "vitest";
import {
  chatAddedToPlanWorks,
  chatDpgfAdditions,
  chatDpgfLines,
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

  it("métré : unités du DPGF ; un relevé de plans n'en accepte que quatre", () => {
    const lignes = [
      line(),
      line({ unite: "plaques", quantite: 13 }),
      line({ unite: "u", quantite: 12.6 }),
      line({ unite: "h", quantite: 6 }),
      line({ unite: "sacs de 25 kg", quantite: 3 }),
      line({ quantite: 0 }),
    ];
    const units = (plan: boolean) => chatDpgfLines({ lignes }, plan).map((l) => l.unit);
    // Dans un relevé, MENAO n'arrondit pas 12,6 unités à la place de l'artisan.
    expect(units(true)).toEqual(["m2", "u", null, null, null, null]);
    expect(units(false)).toEqual(["m2", "u", "u", "h", null, null]);
  });

  it("chiffrage : ses prix suivent, un prix dit par l'artisan est un prix saisi", () => {
    const priced = (origine: string, prix: number | null) => ({
      libelle: "Carrelage 60 x 60 collé",
      quantite: 8.4,
      unite: "m2" as const,
      prix_unitaire_centimes: prix,
      origine,
      metier: "carreleur",
      piece: "Salle de bains",
      detail: null,
    });
    const lines = chatDpgfLines(
      {
        lignes: [line()],
        chiffrage: {
          lignes: [priced("menao", 7_400), priced("artisan", 6_900), priced("menao", null)],
        },
      },
      true,
    );
    expect(lines.map((l) => l.price)).toEqual([
      { cents: 7_400, source: "menao", reference: "Carrelage 60 x 60 collé" },
      { cents: 6_900, source: "manuel", reference: null },
      null,
    ]);
    expect(chatDpgfAdditions(lines, [1, 1, 9], "carreleur")).toEqual([
      expect.objectContaining({
        lot: "carreleur",
        name: "Carrelage 60 x 60 collé",
        designation: "Carrelage 60 x 60 collé — Salle de bains",
        quantityMilli: 8_400,
      }),
    ]);
  });

  it("propose le lot du métier, sinon le premier lot hors démolition", () => {
    expect(guessChatLot(["Cloisons 72/48", "Plaques BA13"], ["peintre", "plaquiste"])).toBe(
      "plaquiste",
    );
    expect(guessChatLot(["Peinture des murs"], ["plaquiste", "peintre"])).toBe("peintre");
    expect(guessChatLot(["Métré"], ["demolition", "climaticien"])).toBe("climaticien");
    expect(guessChatLot(["Métré"], ["demolition"])).toBeNull();
  });

  it("propose aussi le lot d'après le nom donné par l'architecte", () => {
    const lots = [
      "LOT 03 CARRELAGE FAÏENCE",
      "LOT 04 MENUISERIES INTÉRIEURES",
      "LOT 05 PEINTURE",
      "LOT 07 ÉLECTRICITÉ",
    ];
    expect(guessChatLot(["Peinture des plafonds"], lots)).toBe("LOT 05 PEINTURE");
    expect(guessChatLot(["Points lumineux"], lots)).toBe("LOT 07 ÉLECTRICITÉ");
    expect(guessChatLot(["Bloc-porte isoplane 83"], lots)).toBe("LOT 04 MENUISERIES INTÉRIEURES");
  });
});

it("ouvrages ajoutés par le chat : le forfait devient une unité, une journée reste dehors", () => {
  const work = (unit: "forfait" | "jour" | "ml") => ({
    lot: "plaquiste",
    name: "Trappe de visite",
    unit,
    quantityMilli: 1_000,
    detail: null,
    room: "WC",
  });
  expect(
    chatAddedToPlanWorks([work("forfait"), work("jour"), work("ml")], "MENAO").map((w) => w.kind),
  ).toEqual(["nombre", "lineaire"]);
});
