import { describe, expect, it } from "vitest";
import { chatPricingGroups, type ChatWork, priceChatWorks } from "../src/plan-chat-price";

const partition: ChatWork = {
  code: "M1",
  designation: "Cloison 72/48, une plaque par face",
  unit: "m2",
  unitPriceCents: 5_250,
  origin: "menao",
  hoursMilli: 650,
  parts: [
    {
      code: "ba13",
      designation: "Plaque BA13",
      unit: "m2",
      quantityMilli: 2_100,
      unitPriceCents: 420,
    },
    {
      code: "vis",
      designation: "Boîte de vis",
      unit: "u",
      quantityMilli: 22,
      unitPriceCents: 1_490,
    },
  ],
  trade: "plaquiste",
};
const door: ChatWork = {
  code: "E1",
  designation: "Bloc-porte 83 posé",
  unit: "u",
  unitPriceCents: 32_000,
  origin: "devis",
  hoursMilli: null,
  parts: [],
  trade: null,
};
const line = (work: ChatWork, quantity: number, priceCents: number | null = null) => ({
  work,
  quantityMilli: Math.round(quantity * 1000),
  priceCents,
  room: null,
  detail: null,
});

describe("priceChatWorks", () => {
  it("chiffre, compte les heures et la durée pour l'effectif", () => {
    const r = priceChatWorks({ works: [line(partition, 26.45), line(door, 3)], crew: 2 });
    expect(r.lignes.map((l) => [l.total_centimes, l.heures])).toEqual([
      [138_863, 17.19],
      [96_000, null],
    ]);
    // 17,19 h à deux : 1,23 jour, donc un jour et demi.
    expect(r).toMatchObject({
      total_centimes: 234_863,
      heures: 17.19,
      jours: 1.5,
      sans_temps: ["Bloc-porte 83 posé"],
      sans_prix: [],
    });
  });

  it("additionne les fournitures de tous les ouvrages, entières quand elles se vendent à la pièce", () => {
    const r = priceChatWorks({ works: [line(partition, 26.45), line(partition, 10)], crew: 1 });
    expect(r.achats).toEqual([
      {
        libelle: "Plaque BA13",
        quantite: 76.55,
        unite: "m2",
        prix_unitaire_centimes: 420,
        total_centimes: 32_151,
      },
      {
        libelle: "Boîte de vis",
        quantite: 1,
        unite: "u",
        prix_unitaire_centimes: 1_490,
        total_centimes: 1_490,
      },
    ]);
    expect(r.achats_total_centimes).toBe(33_641);
  });

  it("ce qui reste à l'entreprise : seulement quand tout est connu", () => {
    const one = priceChatWorks({ works: [line(partition, 10)], crew: 1, hourCostCents: 3_200 });
    // 525,00 € − 21 m² de plaques (88,20 €) − une boîte de vis (14,90 €) − 6,5 h à 32 €.
    expect(one.marge_centimes).toBe(52_500 - 8_820 - 1_490 - 20_800);
    expect(priceChatWorks({ works: [line(partition, 10)], crew: 1 }).marge_centimes).toBeNull();
    expect(
      priceChatWorks({ works: [line(door, 1)], crew: 1, hourCostCents: 3_200 }).marge_centimes,
    ).toBeNull();
  });

  it("ouvrage de l'artisan sans temps ni fournitures : ceux d'un ouvrage semblable, à son prix", () => {
    const mine = { ...door, code: "b_1", unit: "m2" as const, parts: [], hoursMilli: null };
    const alone = priceChatWorks({ works: [line(mine, 10)], crew: 1 });
    expect([alone.heures, alone.sans_achats]).toEqual([null, [mine.designation]]);
    const helped = priceChatWorks({ works: [{ ...line(mine, 10), like: partition }], crew: 1 });
    expect(helped.total_centimes).toBe(alone.total_centimes);
    expect([helped.heures, helped.sans_achats]).toEqual([6.5, []]);
    expect(helped.achats.length).toBeGreaterThan(0);
    // Une autre unité ne dit rien du temps au mètre carré.
    const other = { ...partition, unit: "u" as const };
    expect(
      priceChatWorks({ works: [{ ...line(mine, 10), like: other }], crew: 1 }).heures,
    ).toBeNull();
  });

  it("le prix donné par l'artisan passe avant ; un ouvrage sans prix est dit", () => {
    const free = { ...door, unitPriceCents: null };
    const r = priceChatWorks({ works: [line(partition, 10, 6_000), line(free, 1)], crew: 1 });
    expect(r.lignes[0]).toMatchObject({ total_centimes: 60_000, origine: "artisan" });
    expect(r).toMatchObject({ total_centimes: 60_000, sans_prix: ["Bloc-porte 83 posé"] });
  });

  it("à l'écran, le même ouvrage dans trois pièces tient sur une ligne", () => {
    const r = priceChatWorks({
      works: [
        { ...line(partition, 16.2), room: "Chambre 1" },
        { ...line(partition, 12.9), room: "Chambre 2" },
        { ...line(partition, 2, 6_000), room: "Chambre 2" },
        { ...line(partition, 11.1), room: "Chambre 1" },
        line(door, 1),
      ],
      crew: 1,
    });
    const groups = chatPricingGroups(r.lignes);
    expect(groups.map((g) => [g.quantite, g.pieces])).toEqual([
      [40.2, ["Chambre 1", "Chambre 2"]],
      [2, ["Chambre 2"]],
      [1, []],
    ]);
    expect(groups.reduce((sum, g) => sum + (g.total_centimes ?? 0), 0)).toBe(r.total_centimes);
  });
});
