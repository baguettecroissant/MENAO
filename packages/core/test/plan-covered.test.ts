import { describe, expect, it } from "vitest";
import {
  coveredBy,
  defaultFinishes,
  keepTenderChoices,
  laidFloor,
  type PlanCounts,
  planTakeoff,
  type TakeoffRoom,
  type TakeoffWork,
} from "../src";

// F-398 (ADR 0567) : une surface ne se compte jamais deux fois. Dossiers inventés.

describe("laidFloor : l'ouvrage pose-t-il un sol ?", () => {
  it.each([
    ["Sol stratifié de 8 mm clipsé, pose flottante sur sous-couche", "parquet"],
    ["Parquet contrecollé chêne", "parquet"],
    ["Fourniture et pose de carrelage grès cérame 60 x 60", "carrelage"],
    ["Carrelage sur chape, y compris plinthes", "carrelage"],
    ["Sol PVC en lés", "sol_souple"],
    ["Lames vinyle clipsées", "sol_souple"],
    ["Moquette", "sol_souple"],
    ["Revêtement de sol au choix du client", "autre"],
    ["Plinthes carrelage", null],
    ["Carrelage mural blanc", null],
    ["Faïence 20 x 20", null],
    ["Ragréage avant carrelage", null],
    ["Carreaux de plâtre de 7 cm", null],
    ["Plan de travail stratifié", null],
    ["Ponçage du parquet", null],
    ["Fenêtre PVC", null],
    ["Isolation sous carrelage", null],
    ["Dépose de la moquette", null],
  ])("%s → %s", (name, floor) => {
    expect(laidFloor(name)).toBe(floor);
  });
});

describe("coveredBy : tout ce que l'ouvrage couvre", () => {
  it.each([
    ["Carrelage 60 x 60, y compris ragréage et plinthes", ["plinthes", "ragreage", "sol"]],
    ["Carrelage hors plinthes", ["sol"]],
    ["Peinture murs et plafonds, 2 couches", ["murs", "plafond"]],
    ["Peinture des plinthes", []],
    ["Faux plafond BA13", ["faux_plafond"]],
    ["Ponçage et vitrification du parquet", ["poncage"]],
    ["Prise de courant", []],
  ])("%s", (name, expected) => {
    expect([...coveredBy(name)].sort()).toEqual(expected);
  });
});

const COUNTS: PlanCounts = {
  portes: 0,
  fenetres: 0,
  wc: 0,
  lavabos: 0,
  douches: 0,
  baignoires: 0,
  eviers: 0,
  escaliers: 0,
};
const room = (name: string, area: number, over: Partial<TakeoffRoom> = {}): TakeoffRoom => ({
  name,
  level: null,
  areaCm2: Math.round(area * 10_000),
  perimeterMm: 14_000,
  heightMm: 2500,
  wet: false,
  habitable: true,
  source: "plan",
  uncertain: false,
  finishes: defaultFinishes({ name, wet: false, habitable: true }),
  ...over,
});
const work = (name: string, at: string | null, quantity: number | null, trade = "menuisier") =>
  ({
    name,
    kind: "surface",
    quantityMilli: quantity,
    source: "calcul",
    detail: null,
    trade,
    page: 1,
    uncertain: false,
    room: at,
    removal: false,
  }) satisfies TakeoffWork;
const lines = (rooms: TakeoffRoom[], works: TakeoffWork[], ...codes: string[]) =>
  planTakeoff(
    rooms,
    COUNTS,
    codes.map((code) => ({ code, label: code })),
    works,
  )
    .filter((l) => l.kind === "poste" && l.quantityMilli !== null)
    .map((l) => [l.designation, l.quantityMilli]);

const BEDROOMS = [room("Chambre 1", 16.2), room("Chambre 2", 12.9), room("Bureau", 11.1)];
const LAMINATE = "Sol stratifié de 8 mm clipsé";

describe("planTakeoff : jamais deux fois la même surface", () => {
  it("un sol écrit pièce par pièce remplace le parquet prévu, en un seul poste", () => {
    const works = [
      work(LAMINATE, "Chambre 1", 16_200),
      work(LAMINATE, "Chambre 2", 12_900),
      work(LAMINATE, "Bureau", 11_100),
    ];
    expect(lines(BEDROOMS, works, "menuisier")).toEqual([
      ["Plinthes bois", 39_510],
      [`${LAMINATE} — Chambre 1, Chambre 2, Bureau`, 40_200],
    ]);
    const post = planTakeoff(BEDROOMS, COUNTS, [{ code: "menuisier", label: "M" }], works).at(-1);
    expect(post).toMatchObject({
      source: "calcul",
      detail: "Chambre 1 : 16,2 + Chambre 2 : 12,9 + Bureau 11,1 = 40,2 m²",
    });
    expect(post?.members).toHaveLength(3);
  });

  it("les autres pièces gardent le revêtement prévu", () => {
    expect(lines(BEDROOMS, [work(LAMINATE, "Bureau", 11_100)], "menuisier")).toEqual([
      ["Parquet", 29_100],
      ["Plinthes bois", 39_510],
      [`${LAMINATE} — Bureau`, 11_100],
    ]);
  });

  it("du carrelage écrit dans une chambre : ni parquet, et son ragréage avec les autres", () => {
    const rooms = [room("Chambre 1", 16.2), room("Entrée", 8.4)];
    const works = [work("Carrelage 60 x 60", "Chambre 1", 16_200, "carreleur")];
    expect(lines(rooms, works, "carreleur", "menuisier")).toEqual([
      ["Ragréage du sol", 24_600],
      ["Carrelage de sol", 8_400],
      ["Plinthes carrelage assorties", 26_340],
      ["Carrelage 60 x 60 — Chambre 1", 16_200],
    ]);
  });

  it("un sol « aucun » ne fait pas naître de ragréage ni de plinthes", () => {
    const bare = room("Salon", 20, {
      finishes: { floor: "aucun", walls: "aucun", ceiling: "aucun", tileHeightMm: null },
    });
    const works = [work("Carrelage 60 x 60", "Salon", 20_000, "carreleur")];
    expect(lines([bare], works, "carreleur")).toEqual([["Carrelage 60 x 60 — Salon", 20_000]]);
  });

  it("faïence et peintures écrites avec leur quantité remplacent la règle", () => {
    const bath = room("Salle de bains", 7.3, {
      finishes: defaultFinishes({ name: "Salle de bains", wet: true, habitable: true }),
    });
    const works = [
      work("Faïence 20 x 20 toute hauteur", "Salle de bains", null, "carreleur"),
      work("Peinture du plafond", "Salle de bains", 7_300, "peintre"),
    ];
    const got = lines([bath, room("Salon", 20)], works, "carreleur", "peintre");
    const names = got.map(([name]) => name);
    expect(names).not.toContain("Faïence murale");
    // Sans quantité sur le plan : périmètre × hauteur, comme la règle.
    expect(got).toContainEqual(["Faïence 20 x 20 toute hauteur — Salle de bains", 27_710]);
    expect(got).toContainEqual(["Peinture des plafonds", 20_000]);
    expect(got).toContainEqual(["Peinture du plafond — Salle de bains", 7_300]);
  });

  it("un sol écrit sans quantité prend la surface de sa pièce", () => {
    const post = planTakeoff(
      BEDROOMS,
      COUNTS,
      [{ code: "menuisier", label: "Menuisier" }],
      [work(LAMINATE, "Bureau", null)],
    ).at(-1);
    expect(post).toMatchObject({
      quantityMilli: 11_100,
      source: "calcul",
      detail: "Surface de la pièce : Bureau = 11,10 m²",
    });
  });

  it("deux WC, un seul décrit : l'autre garde son carrelage", () => {
    const rooms = [room("WC", 1.5), room("WC", 1.9)];
    const works = [work("Sol PVC", "WC", 1_900, "peintre")];
    const got = lines(rooms, works, "carreleur");
    expect(got).toContainEqual(["Carrelage de sol", 1_500]);
  });

  it("une pièce à mesurer : le total des autres, et ce qui manque", () => {
    const works = [
      work("Cloison BA13", "Bureau", 9_000, "plaquiste"),
      work("Cloison BA13", "Entrée", null, "plaquiste"),
    ];
    const post = planTakeoff(BEDROOMS, COUNTS, [{ code: "plaquiste", label: "P" }], works).at(-1);
    expect(post).toMatchObject({
      designation: "Cloison BA13 — Bureau, Entrée",
      quantityMilli: 9_000,
      source: "partiel",
      detail: "Bureau 9 = 9 m² · sans Entrée : à mesurer d'un tracé sur le plan.",
    });
  });

  it("un prix choisi pièce par pièce reste quand les postes sont réunis", () => {
    const works = [work(LAMINATE, "Chambre 1", 16_200), work(LAMINATE, "Bureau", 11_100)];
    const got = keepTenderChoices(
      planTakeoff(BEDROOMS, COUNTS, [{ code: "menuisier", label: "Menuisier" }], works),
      [
        {
          id: "1",
          kind: "poste",
          lot: "LOT 01 MENUISIER",
          designation: `${LAMINATE} — Bureau`,
          unit: "m2",
          quantity_milli: 11_100,
          quantity_source: "calcul",
          quantity_detail: "x",
          unit_price_ht_cents: 5_080,
          price_source: "manuel",
          price_reference: null,
        },
      ],
    ).at(-1);
    expect(got?.price).toEqual({ cents: 5_080, source: "manuel", reference: null });
  });
});
