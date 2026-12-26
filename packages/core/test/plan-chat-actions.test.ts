import { describe, expect, it } from "vitest";
import {
  type ActionState,
  chatActionsDelta,
  chatChanges,
  describeChatAction,
  mergeChatActions,
  resolveChatActions,
} from "../src/plan-chat-actions";

const line = (rank: number, code: string, designation: string, quantity: number | null) => ({
  id: `l${rank}`,
  rank,
  code,
  designation,
  unit: "m2" as const,
  unitLabel: "m²",
  lot: "LOT 05 SOLS",
  quantityMilli: quantity === null ? null : quantity * 1000,
  unitPriceCents: 5_400,
});
const room = (id: string, name: string, level: string) => ({
  id,
  name,
  level,
  areaCm2: 120_000,
  perimeterMm: 14_000,
  heightMm: 2_500,
  floor: "carrelage" as const,
  walls: "peinture" as const,
  ceiling: "peinture" as const,
  tileHeightMm: null,
});
const state: ActionState = {
  lines: [
    line(12, "5.2", "Carrelage grès cérame", 62),
    line(13, "5.3", "Faïence", null),
    line(14, "5.3", "Ragréage", 20),
  ],
  rooms: [
    room("r1", "Chambre 1", "Étage"),
    room("r2", "Chambre 2", "Étage"),
    room("r3", "Salle de bains", "Étage"),
  ],
  lots: [
    { key: "LOT 05 SOLS", label: "LOT 05 SOLS" },
    { key: "LOT 09 ELECTRICITE", label: "LOT 09 ELECTRICITE" },
  ],
  priceOf: (code) =>
    code === "prise_16a" ? { cents: 8_200, reference: "Prise 16 A", source: "menao" } : null,
};

describe("resolveChatActions", () => {
  it("poste : quantité et prix, avec l'avant et l'après", () => {
    const { actions, errors } = resolveChatActions(
      {
        postes: [
          { poste: "5.2", quantite: 69.7 },
          { poste: "#13", prix_unitaire_centimes: 6500 },
        ],
      },
      state,
    );
    expect(errors).toEqual([]);
    expect(actions).toEqual([
      {
        type: "poste",
        id: "l12",
        code: "5.2",
        libelle: "Carrelage grès cérame",
        unite: "m²",
        avant: { quantite_milli: 62_000, prix_centimes: 5_400 },
        apres: { quantite_milli: 69_700, prix_centimes: 5_400 },
        origine: null,
      },
      expect.objectContaining({
        id: "l13",
        apres: { quantite_milli: null, prix_centimes: 6_500 },
      }),
    ]);
    expect(actions.map(describeChatAction)[0]).toBe(
      "5.2 Carrelage grès cérame : quantité 62 m² → 69,7 m²",
    );
  });

  it("un numéro porté par deux postes demande lequel ; un poste absent est dit", () => {
    expect(
      resolveChatActions({ postes: [{ poste: "5.3", quantite: 3 }] }, state).errors[0],
    ).toMatch(/plusieurs postes.*#13.*#14/);
    expect(resolveChatActions({ postes: [{ poste: "9.1", quantite: 3 }] }, state)).toMatchObject({
      actions: [],
      errors: [expect.stringContaining("introuvable")],
    });
    expect(
      resolveChatActions({ postes: [{ poste: "5.2", quantite: 62 }] }, state).errors[0],
    ).toMatch(/déjà/);
  });

  it("prix d'un ouvrage de la bibliothèque : repris par son code, avec son origine", () => {
    const { actions, errors } = resolveChatActions(
      {
        postes: [
          { poste: "#13", code_ouvrage: "prise_16a" },
          { poste: "#14", code_ouvrage: "?" },
        ],
      },
      state,
    );
    expect(actions).toEqual([
      expect.objectContaining({
        id: "l13",
        apres: { quantite_milli: null, prix_centimes: 8_200 },
        origine: { reference: "Prise 16 A", source: "menao" },
      }),
    ]);
    expect(errors[0]).toMatch(/cherche-le/);
  });

  it("coefficient : tous les prix d'un lot ou du DPGF, avec le total avant et après", () => {
    const { actions, errors } = resolveChatActions(
      { coefficients: [{ lot: "sols", coefficient: 1.05 }] },
      state,
    );
    expect(errors).toEqual([]);
    // 62 et 20 m² à 54,00 € ; le poste sans quantité compte pour zéro. 54,00 € × 1,05 = 56,70 €.
    expect(actions).toEqual([
      {
        type: "coefficient",
        lot: "LOT 05 SOLS",
        lot_libelle: "LOT 05 SOLS",
        coefficient: 1.05,
        postes: 3,
        avant_centimes: 82 * 5_400,
        apres_centimes: 82 * 5_670,
      },
    ]);
    expect(actions.map(describeChatAction).join()).toMatch(
      /lot LOT 05 SOLS × 1,05 : 3 postes, 4\s428 € →/,
    );
    expect(
      resolveChatActions({ coefficients: [{ coefficient: 0.97 }] }, state).actions,
    ).toMatchObject([{ lot: null, lot_libelle: null, postes: 3 }]);
  });

  it("DPGF calculé des plans : le métier désigne son lot numéroté, unités du relevé seulement", () => {
    const plans: ActionState = {
      ...state,
      lines: [{ ...line(3, "1.2", "Peinture des murs", 40), lot: "LOT 01 PEINTRE" }],
      lots: [{ key: "peintre", label: "Peintre" }],
      units: ["m2", "u"],
    };
    const { actions, errors } = resolveChatActions(
      {
        coefficients: [{ lot: "Peintre", coefficient: 1.1 }],
        ajouts: [
          {
            lot: "Peintre",
            ouvrages: [
              { designation: "Lessivage", unite: "m2", quantite: 12 },
              { designation: "Régie", unite: "jour", quantite: 2 },
            ],
          },
        ],
      },
      plans,
    );
    expect(errors).toEqual([expect.stringContaining("Régie")]);
    expect(actions.map((a) => a.type)).toEqual(["coefficient", "ajout"]);
    const moved = { ...plans, lines: plans.lines.map((l) => ({ ...l, lot: "LOT 02 PEINTRE" })) };
    expect(chatChanges(actions, moved).lines).toMatchObject([{ unitPriceHtCents: 5_940 }]);
  });

  it("coefficient refusé : lot sans prix, valeur neutre ou folle", () => {
    const { actions, errors } = resolveChatActions(
      {
        coefficients: [
          { lot: "electricite", coefficient: 1.1 },
          { coefficient: 1 },
          { coefficient: 40 },
        ],
      },
      state,
    );
    expect(actions).toEqual([]);
    expect(errors).toHaveLength(3);
  });

  it("DPGF reçu : les pièces se changent dans le relevé", () => {
    const r = resolveChatActions(
      { pieces: [{ piece: "chambres", sol: "parquet" }] },
      { ...state, rooms: [] },
    );
    expect(r).toMatchObject({ actions: [], errors: [expect.stringContaining("relevé")] });
  });

  it("pièces : « chambres » change toutes les chambres, une faïence apporte sa hauteur", () => {
    const { actions } = resolveChatActions(
      {
        pieces: [
          { piece: "chambres", sol: "parquet" },
          { piece: "SDB", hauteur_faience_m: 2 },
        ],
      },
      state,
    );
    expect(actions.map(describeChatAction)).toEqual([
      "Chambre 1 (Étage) : sol carrelage → parquet",
      "Chambre 2 (Étage) : sol carrelage → parquet",
      "Salle de bains (Étage) : murs peinture → faience, faïence vide → 2 m",
    ]);
  });

  it("une surface ne se donne pas à plusieurs pièces d'un coup", () => {
    const r = resolveChatActions({ pieces: [{ piece: "chambres", surface_m2: 13 }] }, state);
    expect(r).toMatchObject({ actions: [], errors: [expect.stringContaining("pièce par pièce")] });
  });

  it("ajout : dans un lot existant, avec une unité connue", () => {
    const { actions, errors } = resolveChatActions(
      {
        ajouts: [
          {
            lot: "électricité",
            ouvrages: [
              {
                designation: "Prise 16 A",
                unite: "u",
                quantite: 3,
                piece: "Séjour",
                code_ouvrage: "prise_16a",
              },
              { designation: "Câble", unite: "truc", quantite: 3 },
            ],
          },
          { lot: "charpente", ouvrages: [{ designation: "Panne", unite: "ml", quantite: 4 }] },
        ],
      },
      state,
    );
    expect(actions).toEqual([
      {
        type: "ajout",
        lot: "LOT 09 ELECTRICITE",
        lot_libelle: "LOT 09 ELECTRICITE",
        ouvrages: [
          {
            libelle: "Prise 16 A",
            unite: "u",
            quantite_milli: 3000,
            prix_centimes: 8_200,
            origine: { reference: "Prise 16 A", source: "menao" },
            detail: null,
            piece: "Séjour",
          },
        ],
      },
    ]);
    expect(errors).toHaveLength(2);
  });
});

describe("chatChanges", () => {
  it("un prix changé puis multiplié part du prix changé", () => {
    const { actions } = resolveChatActions(
      {
        postes: [{ poste: "#12", prix_unitaire_centimes: 6_000 }],
        coefficients: [{ coefficient: 1.1 }],
      },
      state,
    );
    expect(
      chatChanges(actions, state).lines.map((l) => [l.id, l.quantityMilli, l.unitPriceHtCents]),
    ).toEqual([
      ["l12", 62_000, 6_600],
      ["l13", null, 5_940],
      ["l14", 20_000, 5_940],
    ]);
  });

  it("n'écrit que ce que l'action change, sur les valeurs d'aujourd'hui", () => {
    const { actions } = resolveChatActions(
      {
        postes: [{ poste: "5.2", quantite: 69.7 }],
        pieces: [{ piece: "Chambre 1", sol: "parquet", hauteur_m: 2.6 }],
        ajouts: [{ lot: "sols", ouvrages: [{ designation: "Seuil", unite: "u", quantite: 2 }] }],
      },
      state,
    );
    // Entre-temps, l'artisan a changé le prix du poste et les murs de la chambre.
    const now = {
      lines: state.lines.map((l) => ({ ...l, unitPriceCents: 6_000 })),
      rooms: state.rooms.map((r) => ({ ...r, walls: "aucun" as const })),
    };
    expect(chatChanges(actions, now)).toEqual({
      lines: [
        {
          id: "l12",
          quantityMilli: 69_700,
          unitPriceHtCents: 6_000,
          priceSource: null,
          priceReference: null,
        },
      ],
      finishes: [
        { id: "r1", floor: "parquet", walls: "aucun", ceiling: "peinture", tileHeightMm: null },
      ],
      measures: [{ id: "r1", areaCm2: 120_000, perimeterMm: 14_000, heightMm: 2_600 }],
      added: [
        {
          lot: "LOT 05 SOLS",
          name: "Seuil",
          designation: "Seuil",
          unit: "u",
          quantityMilli: 2_000,
          unitPriceHtCents: null,
          detail: null,
          room: null,
          priceSource: null,
          priceReference: null,
        },
      ],
      gone: [],
    });
    expect(chatChanges(actions, { lines: [], rooms: [] }).gone).toEqual([
      "Carrelage grès cérame",
      "Chambre 1 (Étage)",
    ]);
  });
});

describe("mergeChatActions", () => {
  const propose = (input: object) => resolveChatActions(input, state).actions;
  const plug = (designation: string, quantite: number) => ({
    lot: "electricite",
    ouvrages: [{ designation, unite: "u", quantite }],
  });

  it("le même poste prend sa dernière valeur, les autres s'ajoutent", () => {
    const merged = mergeChatActions(
      propose({ postes: [{ poste: "#12", quantite: 60 }] }),
      propose({
        postes: [
          { poste: "#12", quantite: 69.7 },
          { poste: "#14", quantite: 25 },
        ],
      }),
    );
    expect(merged.map((a) => a.type === "poste" && a.apres.quantite_milli)).toEqual([
      69_700, 25_000,
    ]);
  });

  it("ajouts au même lot : réunis, un ouvrage corrigé une seule fois", () => {
    const merged = mergeChatActions(
      propose({ ajouts: [plug("Prise 16 A", 3), plug("Va-et-vient", 1)].slice(0, 1) }),
      propose({
        ajouts: [
          {
            lot: "electricite",
            ouvrages: [...plug("Prise 16 A", 4).ouvrages, ...plug("Va-et-vient", 1).ouvrages],
          },
        ],
      }),
    );
    expect(merged).toHaveLength(1);
    expect(
      merged[0]?.type === "ajout" && merged[0].ouvrages.map((w) => [w.libelle, w.quantite_milli]),
    ).toEqual([
      ["Prise 16 A", 4_000],
      ["Va-et-vient", 1_000],
    ]);
  });
});

it("écart de total : postes et ajouts s'additionnent, une pièce oblige à recalculer", () => {
  const prepared = (input: object) => resolveChatActions(input, state).actions;
  const both = prepared({
    postes: [{ poste: "5.2", quantite: 72 }],
    ajouts: [
      {
        lot: "sols",
        ouvrages: [
          { designation: "Dépose", unite: "m2", quantite: 10, prix_unitaire_centimes: 2_000 },
        ],
      },
    ],
  });
  expect(chatActionsDelta(both)).toBe(10 * 5_400 + 10 * 2_000);
  expect(chatActionsDelta(prepared({ coefficients: [{ coefficient: 1.05 }] }))).toBe(82 * 270);
  expect(
    chatActionsDelta(prepared({ pieces: [{ piece: "Chambre 1", sol: "parquet" }] })),
  ).toBeNull();
});
