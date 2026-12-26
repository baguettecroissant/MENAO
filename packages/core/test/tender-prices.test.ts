import { describe, expect, it, vi } from "vitest";
import {
  DEMOLITION_LOT,
  type PriceHistoryLine,
  type PricedCatalogueWork,
  tenderPricer,
} from "../src";

// Lot F-378 : les prix proposés dans un appel d'offres. Catalogue et devis sont inventés.

const priced = (unit: string, designation: string, priceCents: number | null, keywords = "") =>
  ({
    code: designation,
    unit,
    designation,
    description: null,
    family: null,
    keywords: keywords ? keywords.split(", ") : [],
    essential: false,
    trade: "",
    pricing: { priceCents },
  }) as unknown as PricedCatalogueWork;

const SHELVES: Record<string, PricedCatalogueWork[]> = {
  electricien: [
    priced("u", "Création d'une prise de courant 16 A encastrée", 10_100, "point de prise"),
    priced("u", "Remplacement d'une prise par un modèle avec chargeur USB", 5900, "prise usb"),
  ],
  peintre: [priced("m2", "Peinture mate sur murs, impression et deux couches", 2400)],
  carreleur: [
    priced("m2", "Sol souple PVC en rouleau collé", 4100),
    priced("u", "Seau de colle", null),
  ],
  plombier: [priced("u", "Dépose d'une baignoire", 20_000)],
  commun: [priced("forfait", "Nettoyage de fin de travaux d'un logement", 26_000)],
};
const worksOf = () => vi.fn(async (trade: string) => SHELVES[trade] ?? []);

const line = (
  designation: string,
  unit: PriceHistoryLine["unit"],
  unitPriceHtCents: number,
  source?: PriceHistoryLine["source"],
  usedOn = "2026-11-03",
): PriceHistoryLine => ({ designation, unit, unitPriceHtCents, usedOn, source });

const PRICES = [
  line("Pose prise 16A encastrée", "u", 8500),
  line("Peinture murs 2 couches", "m2", 1900, "devis", "2026-10-01"),
  line("Peinture murs 2 couches", "m2", 2100),
];

describe("tenderPricer : les prix de l'entreprise, puis la bibliothèque MENAO", () => {
  it("prend d'abord la ligne de l'entreprise, la plus récente", async () => {
    const load = worksOf();
    const [paint] = await tenderPricer(
      PRICES,
      ["peintre"],
      load,
    )([{ designation: "Peinture des murs, deux couches", unit: "m2" }]);
    expect(paint).toEqual({
      unitPriceHtCents: 2100,
      reference: "Peinture murs 2 couches",
      source: "devis",
    });
    // Rien ne reste à chercher : la bibliothèque MENAO n'est pas lue.
    expect(load).not.toHaveBeenCalled();
  });

  it("préfère la bibliothèque de l'entreprise à ses anciens devis", async () => {
    const lines = [
      ...PRICES,
      line("Peinture murs 2 couches", "m2", 2300, "bibliotheque", "2025-01-01"),
    ];
    const [paint] = await tenderPricer(
      lines,
      [],
      worksOf(),
    )([{ designation: "Peinture murs, deux couches", unit: "m2" }]);
    expect(paint).toMatchObject({ unitPriceHtCents: 2300, source: "bibliotheque" });
  });

  it("ne donne pas le prix d'un autre ouvrage aux mots voisins", async () => {
    const [usb] = await tenderPricer(
      PRICES,
      ["electricien"],
      worksOf(),
    )([{ designation: "Prise USB", unit: "u" }]);
    expect(usb).toEqual({
      unitPriceHtCents: 5900,
      reference: "Remplacement d'une prise par un modèle avec chargeur USB",
      source: "menao",
    });
  });

  it("reconnaît, par l'ouvrage MENAO, ce que l'entreprise chiffre sous un autre nom", async () => {
    const posts = [{ designation: "Point de prise de courant", unit: "u" as const }];
    const [own] = await tenderPricer(PRICES, ["electricien"], worksOf())(posts);
    expect(own).toEqual({
      unitPriceHtCents: 8500,
      reference: "Pose prise 16A encastrée",
      source: "devis",
    });
    const [menao] = await tenderPricer([], ["electricien"], worksOf())(posts);
    expect(menao).toMatchObject({ unitPriceHtCents: 10_100, source: "menao" });
  });

  it("écarte la moitié d'un ouvrage détaillé dans un devis", async () => {
    const lines = [
      line("Peinture mate sur murs (fournitures)", "m2", 600),
      line("Peinture mate sur murs (main d'œuvre)", "m2", 1500),
    ];
    const [paint] = await tenderPricer(
      lines,
      ["peintre"],
      worksOf(),
    )([{ designation: "Peinture mate sur murs", unit: "m2" }]);
    expect(paint).toMatchObject({ unitPriceHtCents: 2400, source: "menao" });
  });

  it("rend les prix dans l'ordre des postes, et rien pour un poste inconnu", async () => {
    const prices = await tenderPricer(
      [],
      ["peintre"],
      worksOf(),
    )([
      { designation: "Peinture mate sur murs", unit: "m2" },
      { designation: "Poste inconnu", unit: "m2" },
      { designation: "Nettoyage d'un logement en fin de travaux", unit: "forfait" },
    ]);
    expect(prices.map((price) => price?.unitPriceHtCents ?? null)).toEqual([2400, null, 26_000]);
  });
});

describe("tenderPricer : le métier du lot, puis les métiers voisins", () => {
  it("n'ouvre les métiers voisins que pour les postes restés sans prix", async () => {
    const load = worksOf();
    const price = tenderPricer([], ["peintre"], load);
    await price([{ designation: "Peinture mate sur murs", unit: "m2" }]);
    expect(load.mock.calls.map(([trade]) => trade)).toEqual(["peintre", "commun"]);

    const [floor] = await price([{ designation: "Sol souple PVC collé", unit: "m2" }]);
    expect(floor?.unitPriceHtCents).toBe(4100);
    expect(load.mock.calls.map(([trade]) => trade)).toContain("carreleur");
  });

  it("cherche dans le métier du lot, et n'ouvre chaque métier qu'une fois", async () => {
    const load = worksOf();
    const posts = ["peintre", "carreleur"].map((trade) => ({
      designation: "Peinture mate sur murs",
      unit: "m2" as const,
      trade,
    }));
    const [own, other] = await tenderPricer([], ["plombier"], load)(posts);
    expect(own?.unitPriceHtCents).toBe(2400);
    expect(other).toBeNull();
    const asked = load.mock.calls.map(([trade]) => trade);
    expect(asked).toHaveLength(new Set(asked).size);
    expect(asked).toEqual(expect.arrayContaining(["peintre", "carreleur", "commun"]));
  });

  it("cherche dans tous les métiers d'un lot qui en réunit plusieurs", async () => {
    const load = worksOf();
    const [floor, wall] = await tenderPricer(
      [],
      ["couvreur"],
      load,
    )([
      { designation: "Sol souple PVC collé", unit: "m2", trade: ["peintre", "carreleur"] },
      { designation: "Peinture mate sur murs", unit: "m2", trade: ["peintre", "carreleur"] },
    ]);
    expect([floor?.unitPriceHtCents, wall?.unitPriceHtCents]).toEqual([4100, 2400]);
    expect(load).not.toHaveBeenCalledWith("couvreur");
  });

  it("sans nom de lot, suit le métier que dit le poste, après ceux de l'entreprise", async () => {
    const load = worksOf();
    const [paint, unknown] = await tenderPricer(
      [],
      ["electricien"],
      load,
    )([
      { designation: "Peinture mate sur murs", unit: "m2", trade: [] },
      { designation: "Peinture mate sur murs", unit: "m2", trade: "electricien" },
    ]);
    expect(paint?.unitPriceHtCents).toBe(2400);
    expect(unknown).toBeNull();
  });

  it("cherche les déposes d'un plan chez tous les métiers concernés", async () => {
    const load = worksOf();
    const [bath] = await tenderPricer(
      [],
      ["plaquiste"],
      load,
    )([{ designation: "Baignoire à déposer — Salle d'eau", unit: "u", trade: DEMOLITION_LOT }]);
    expect(bath).toMatchObject({ unitPriceHtCents: 20_000, reference: "Dépose d'une baignoire" });
    expect(load).not.toHaveBeenCalledWith(DEMOLITION_LOT);
  });

  it("cherche une dépose chez tous les métiers, même dans un lot de gros œuvre", async () => {
    const load = worksOf();
    const price = tenderPricer([], [], load);
    const [bath, paint] = await price([
      { designation: "Dépose de baignoire", unit: "u", trade: "macon" },
      { designation: "Lasure sur murs", unit: "m2", trade: "macon" },
    ]);
    expect(bath?.reference).toBe("Dépose d'une baignoire");
    expect(paint).toBeNull();
  });

  it("ne propose rien sans prix ni sans catalogue", async () => {
    const posts = [{ designation: "Seau de colle", unit: "u" as const }];
    expect(await tenderPricer([], ["carreleur"], worksOf())(posts)).toEqual([null]);
    expect(await tenderPricer([], ["carreleur"], async () => [])(posts)).toEqual([null]);
    expect(await tenderPricer([], [], worksOf())([])).toEqual([]);
  });
});
