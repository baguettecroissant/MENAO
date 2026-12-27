import { describe, expect, it } from "vitest";
import {
  purchaseLine,
  purchaseList,
  type PurchasePart,
  type PurchaseWork,
  supplyNames,
  workOfLine,
} from "../src/purchase-list";

const part = (key: string, quantityMilli: number, over: Partial<PurchasePart> = {}) => ({
  key,
  designation: key,
  unit: "u",
  quantityMilli,
  unitPriceCents: 100,
  own: false,
  supplier: null,
  reference: null,
  ...over,
});
const tiles: PurchaseWork = {
  designation: "Carrelage collé",
  unit: "m2",
  trade: "carreleur",
  hoursMilli: 900,
  parts: [
    part("Carreau", 1_050, { unit: "m2", unitPriceCents: 2_500 }),
    part("Colle", 4_500, { unit: "kg", unitPriceCents: 90 }),
  ],
};
const faience: PurchaseWork = {
  designation: "Faïence murale",
  unit: "m2",
  trade: "carreleur",
  hoursMilli: 1_200,
  parts: [
    part("Carreau mural", 1_050, { unit: "m2", unitPriceCents: 2_000 }),
    part("Colle", 4_000, { unit: "kg", unitPriceCents: 90 }),
  ],
};
const socket: PurchaseWork = {
  designation: "Prise 16 A",
  unit: "u",
  trade: "electricien",
  hoursMilli: 500,
  parts: [part("Boîte", 1_000), part("Vis", 2_500, { unitPriceCents: null })],
};
const line = (work: PurchaseWork | null, quantityMilli: number, designation?: string) => ({
  designation: designation ?? work?.designation ?? "Ligne libre",
  unit: work?.unit ?? "u",
  quantityMilli,
  work,
});

describe("fournitures à commander", () => {
  it("réunit la même fourniture de plusieurs lignes, arrondie au-dessus", () => {
    const list = purchaseList([line(tiles, 20_000), line(faience, 8_333)]);
    const glue = list.items.find((i) => i.key === "Colle");
    // 20 × 4,5 + 8,333 × 4 = 123,332 kg
    expect(glue).toMatchObject({
      quantityMilli: 123_340,
      totalCents: 11_101,
      lines: ["Carrelage collé", "Faïence murale"],
    });
    expect(list.hoursMilli).toBe(28_000);
    expect(list.items.map((i) => i.key)).toEqual(["Carreau", "Carreau mural", "Colle"]);
    expect(list.totalCents).toBe(52_500 + 17_500 + 11_101);
  });

  it("achète entière une fourniture à la pièce, et compte à part celles sans prix", () => {
    const list = purchaseList([line(socket, 3_000)]);
    expect(list.items.map((i) => [i.key, i.quantityMilli, i.totalCents])).toEqual([
      ["Boîte", 3_000, 300],
      ["Vis", 8_000, null],
    ]);
    expect(list.unpriced).toBe(1);
  });

  it("garde les métiers dans l'ordre du devis", () => {
    const list = purchaseList([line(socket, 1_000), line(tiles, 1_000)]);
    expect(list.items.map((i) => i.trade)).toEqual([
      "electricien",
      "electricien",
      "carreleur",
      "carreleur",
    ]);
  });

  it("dit les lignes sans ouvrage connu ou comptées dans une autre unité", () => {
    const list = purchaseList([
      line(null, 1_000),
      { ...line(tiles, 1_000, "Carrelage, au forfait"), unit: "forfait" },
    ]);
    expect(list.items).toEqual([]);
    expect(list.missing).toEqual(["Ligne libre", "Carrelage, au forfait"]);
  });

  it("compte de même un ouvrage à l'unité et un ensemble", () => {
    const list = purchaseList([{ ...line(socket, 2_000), unit: "forfait" }]);
    expect(list.items.find((i) => i.key === "Boîte")?.quantityMilli).toBe(2_000);
    expect(list.missing).toEqual([]);
  });

  it("range à part ce qui se loue ou s'évacue : cela ne se commande pas chez le fournisseur", () => {
    const names: [string, string][] = [
      ["Étai métallique réglable, location par jour", "jour"],
      ["Gravats inertes, transport et mise en décharge", "m3"],
      ["Benne de 8 m³ pour gravats, pose, enlèvement et traitement", "u"],
      ["Mise en déchetterie professionnelle de bois et de platelages", "m3"],
      ["Usure de disque diamant, par mètre de sciage", "ml"],
      ["Robinet de vidange 1/2 pouce", "u"],
      ["Sac à gravats renforcé", "u"],
      ["Traitement hydrofuge et anti-taches", "l"],
      ["Bloc autonome d'évacuation LED 45 lumens", "u"],
      ["Béton prêt à l'emploi C25/30, livré en toupie", "m3"],
    ];
    const work = { ...socket, parts: names.map(([name, unit]) => part(name, 1_000, { unit })) };
    const list = purchaseList([line(work, 1_000)]);
    expect(list.services.map((i) => i.designation).sort()).toEqual(
      names
        .slice(0, 5)
        .map(([name]) => name)
        .sort(),
    );
    expect(list.items).toHaveLength(5);
    expect(list.totalCents).toBe(500);
  });

  it("retire ce qu'un avenant enlève, sans jamais descendre sous zéro", () => {
    const list = purchaseList([
      line(tiles, 20_000),
      line(tiles, -5_000),
      line(socket, 1_000),
      line(socket, -2_000),
    ]);
    expect(list.items.map((i) => [i.key, i.quantityMilli])).toEqual([
      ["Carreau", 15_750],
      ["Colle", 67_500],
    ]);
    expect(purchaseList([line(null, -1_000)]).missing).toEqual([]);
  });

  it("préfère le prix, le fournisseur et la référence de l'entreprise", () => {
    const own = part("Colle", 4_500, {
      unit: "kg",
      unitPriceCents: 70,
      own: true,
      supplier: "Négoce Azur",
    });
    const list = purchaseList([
      line(faience, 1_000),
      line({ ...tiles, designation: "Mon carrelage", parts: [own] }, 1_000),
    ]);
    expect(list.items.find((i) => i.key === "Colle")).toMatchObject({
      unitPriceCents: 70,
      supplier: "Négoce Azur",
      quantityMilli: 8_500,
      totalCents: 595,
    });
  });

  it("ne marque « à vérifier » que ce qui vient seulement d'ouvrages ressemblants", () => {
    const list = purchaseList([
      { ...line(faience, 1_000, "Pose faïence"), near: true },
      line(tiles, 1_000),
    ]);
    expect(list.items.map((i) => [i.key, i.near])).toEqual([
      ["Carreau", false],
      ["Carreau mural", true],
      ["Colle", false],
    ]);
    expect(list.sources).toEqual([
      { line: "Pose faïence", work: "Faïence murale", near: true },
      { line: "Carrelage collé", work: "Carrelage collé", near: false },
    ]);
  });
});

describe("ouvrage d'une ligne de devis", () => {
  const works = {
    byId: new Map([["w1", tiles]]),
    byName: (name: string) => [faience, socket].find((w) => w.designation === name) ?? null,
  };

  it("suit son lien, puis l'ouvrage dont vient le prix, puis son nom", () => {
    expect(workOfLine({ designation: "Sol", workId: "w1" }, works)).toBe(tiles);
    expect(
      workOfLine(
        {
          designation: "2.1 Revêtement",
          origin: { source: "menao", priceRef: "Faïence murale" },
        },
        works,
      ),
    ).toBe(faience);
    expect(workOfLine({ designation: "3.2.1 Prise 16 A" }, works)).toBe(socket);
    expect(workOfLine({ designation: "Autre chose" }, works)).toBeNull();
  });

  it("partage un ouvrage détaillé entre ses deux lignes", () => {
    const halves = ["Sol (fournitures)", "Sol (main d'œuvre)"].map((designation) =>
      purchaseLine({ designation, unit: "m2", quantityMilli: 2_000 }, { work: tiles, near: false }),
    );
    const list = purchaseList(halves);
    expect(list.items.find((i) => i.key === "Carreau")?.quantityMilli).toBe(2_100);
    expect(list.hoursMilli).toBe(1_800);
    expect(purchaseLine({ designation: "Sol", unit: "m2", quantityMilli: 1 }, null)).toEqual({
      designation: "Sol",
      unit: "m2",
      quantityMilli: 1,
      near: false,
      work: null,
    });
  });

  it("n'utilise pas un prix à chiffrer ni une ligne des réglages", () => {
    expect(
      supplyNames({ designation: "Déplacement", origin: { source: "reglages", priceRef: "X" } }),
    ).toEqual(["Déplacement"]);
    expect(supplyNames({ designation: "LOT 2.1 Peinture (fournitures)" })).toEqual([
      "LOT 2.1 Peinture (fournitures)",
      "LOT 2.1 Peinture",
      "Peinture (fournitures)",
    ]);
  });
});
