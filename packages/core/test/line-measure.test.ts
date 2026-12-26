import { describe, expect, it } from "vitest";
import {
  followRooms,
  lineMeasured,
  lineWays,
  parseLineMeasure,
  parseSlope,
  roomAmount,
  scaleFromLines,
  type LineMark,
  type LineMeasure,
} from "../src/line-measure";

const mark = (over: Partial<LineMark>): LineMark => ({
  kind: "surface",
  name: "",
  roomId: null,
  file: 1,
  page: 1,
  points: "0,0 100,0 100,100",
  amount: 0,
  minus: false,
  ...over,
});

describe("lineWays : comment un poste se mesure d'après son unité", () => {
  it("un carrelage se mesure par sa surface, une cloison par sa longueur et sa hauteur", () => {
    expect(lineWays("m2", "Carrelage au sol 60 × 60")).toEqual(["surface", "paroi"]);
    expect(lineWays("m2", "Cloison en plaques de plâtre 72/48")).toEqual(["paroi", "surface"]);
    expect(lineWays("m2", "Faïence murale des salles de bains")).toEqual(["paroi", "surface"]);
    expect(lineWays("m2", "Peinture des plafonds")).toEqual(["surface", "paroi"]);
    // Un plafond, même « entre murs », se lit à plat.
    expect(lineWays("m2", "Faux plafond entre murs")).toEqual(["surface", "paroi"]);
  });
  it("un toit se mesure à plat puis avec sa pente ; une toiture-terrasse reste à plat (F-407)", () => {
    expect(lineWays("m2", "Couverture en tuiles canal")).toEqual(["pente", "surface"]);
    expect(lineWays("m2", "Isolation des rampants 220 mm")).toEqual(["pente", "surface"]);
    expect(lineWays("m2", "Écran de sous-toiture")).toEqual(["pente", "surface"]);
    expect(lineWays("m2", "Étanchéité de toiture-terrasse")).toEqual(["surface", "paroi"]);
    expect(lineWays("m2", "Sol en ardoise")).toEqual(["surface", "paroi"]);
    expect(lineWays("m2", "Isolation des combles perdus")).toEqual(["surface", "paroi"]);
  });
  it("mètres, mètres cubes et unités ont une seule façon ; le reste ne se mesure pas", () => {
    expect(lineWays("ml", "Plinthes")).toEqual(["longueur"]);
    expect(lineWays("m", "Tranchée")).toEqual(["longueur"]);
    expect(lineWays("m3", "Dalle en béton")).toEqual(["volume"]);
    expect(lineWays("u", "Prise 16 A")).toEqual(["nombre"]);
    for (const unit of ["forfait", "h", "jour", "kg", "l", null]) {
      expect(lineWays(unit, "Installation de chantier")).toEqual([]);
    }
  });
});

describe("lineMeasured : quantité du poste et son calcul", () => {
  it("additionne les surfaces et retire ce qui se déduit", () => {
    expect(
      lineMeasured({
        way: "surface",
        heightMm: null,
        marks: [
          mark({ name: "Séjour", amount: 284000 }),
          mark({ name: "Chambre", amount: 121000 }),
          mark({ name: "Trémie", amount: 20000, minus: true }),
        ],
      }),
    ).toEqual({
      quantityMilli: 38500,
      detail: "Séjour 28,40 + Chambre 12,10 − Trémie 2,00 = 38,50 m²",
    });
  });
  it("une cloison : longueurs × hauteur, ouvertures déduites en longueur", () => {
    expect(
      lineMeasured({
        way: "paroi",
        heightMm: 2500,
        marks: [
          mark({ kind: "longueur", amount: 4200 }),
          mark({ name: "Séjour", amount: 21600 }),
          mark({ kind: "longueur", name: "Baie", amount: 2400, minus: true }),
        ],
      }),
    ).toEqual({
      quantityMilli: 58500,
      detail: "(4,20 + Séjour 21,60 − Baie 2,40) × 2,50 m de haut = 58,50 m²",
    });
  });
  it("un volume : surface × épaisseur ; un nombre ; une longueur", () => {
    expect(
      lineMeasured({ way: "volume", heightMm: 120, marks: [mark({ amount: 500000 })] }),
    ).toEqual({ quantityMilli: 6000, detail: "50,00 × 0,12 m d'épaisseur = 6,00 m³" });
    expect(
      lineMeasured({
        way: "nombre",
        heightMm: null,
        marks: [
          mark({ kind: "comptage", name: "Étage", amount: 7 }),
          mark({ kind: "comptage", amount: 5 }),
        ],
      }),
    ).toEqual({ quantityMilli: 12000, detail: "Étage 7 + 5 = 12" });
    expect(
      lineMeasured({
        way: "longueur",
        heightMm: null,
        marks: [mark({ kind: "longueur", amount: 12345 })],
      }),
    ).toEqual({ quantityMilli: 12345, detail: "12,35 ml" });
  });
  it("un toit : surface du plan × coefficient de pente (F-407)", () => {
    const marks = [mark({ name: "Pan sud", amount: 450000 }), mark({ amount: 380000 })];
    expect(lineMeasured({ way: "pente", heightMm: null, slopeBp: 3000, marks })).toEqual({
      quantityMilli: 86655,
      detail: "(Pan sud 45,00 + 38,00) × 1,044 (pente de 30 %) = 86,66 m²",
    });
    expect(lineMeasured({ way: "pente", heightMm: null, marks })).toBeNull();
    expect(
      lineMeasured({ way: "pente", heightMm: null, slopeBp: 3250, marks: marks.slice(0, 1) }),
    ).toEqual({
      quantityMilli: 47317,
      detail: "Pan sud 45,00 × 1,051 (pente de 32,5 %) = 47,32 m²",
    });
  });
  it("une paroi : la surface des ouvertures se retire après la hauteur (F-407)", () => {
    const wall = {
      way: "paroi" as const,
      heightMm: 2500,
      marks: [mark({ kind: "longueur", amount: 12000 })],
    };
    expect(lineMeasured({ ...wall, openingsCm2: 42500 })).toEqual({
      quantityMilli: 25750,
      detail: "12,00 × 2,50 m de haut − 4,25 m² d'ouvertures = 25,75 m²",
    });
    expect(lineMeasured({ ...wall, openingsCm2: 400000 })).toBeNull();
    // Les ouvertures ne comptent que pour une paroi.
    expect(
      lineMeasured({
        way: "surface",
        heightMm: null,
        openingsCm2: 42500,
        marks: [mark({ amount: 100000 })],
      })?.quantityMilli,
    ).toBe(10000);
  });
  it("rien à rendre sans mesure, sans hauteur, ou quand tout se déduit", () => {
    expect(lineMeasured({ way: "surface", heightMm: null, marks: [] })).toBeNull();
    expect(
      lineMeasured({ way: "paroi", heightMm: null, marks: [mark({ amount: 4000 })] }),
    ).toBeNull();
    expect(
      lineMeasured({
        way: "surface",
        heightMm: null,
        marks: [mark({ amount: 1000 }), mark({ amount: 1000, minus: true })],
      }),
    ).toBeNull();
  });
  it("un calcul très long reste lisible : 1 000 caractères au plus", () => {
    const marks = Array.from({ length: 80 }, (_, i) =>
      mark({ name: `Pièce au nom assez long ${i}`, amount: 100000 }),
    );
    const done = lineMeasured({ way: "surface", heightMm: null, marks });
    expect(done?.quantityMilli).toBe(800000);
    expect(done?.detail.length).toBeLessThanOrEqual(1000);
    expect(done?.detail).toMatch(/… \(80 mesures\) = 800,00 m²$/);
  });
});

describe("scaleFromLines : l'échelle d'une page déjà mesurée pour un poste (F-407)", () => {
  // 1 px = 10 mm.
  const wall = mark({ kind: "longueur", points: "0,0 500,0", amount: 5000 });
  const floor = mark({ points: "0,0 400,0 400,300 0,300", amount: 120_000 });
  const measure = (way: LineMeasure["way"], ...marks: LineMark[]): LineMeasure => ({
    way,
    heightMm: 2500,
    marks,
  });
  it("vient d'une longueur, d'une surface ou du tour d'une pièce", () => {
    expect(scaleFromLines([measure("paroi", wall)], 1, 1)).toBe(10);
    expect(scaleFromLines([measure("surface", floor)], 1, 1)).toBeCloseTo(10, 6);
    expect(scaleFromLines([measure("paroi", { ...floor, amount: 14_000 })], 1, 1)).toBe(10);
  });
  it("le plus long tracé l'emporte ; rien d'une autre page, d'un comptage ou d'une pièce", () => {
    const small = mark({ kind: "longueur", points: "0,0 50,0", amount: 530 });
    expect(scaleFromLines([measure("longueur", small), measure("paroi", wall)], 1, 1)).toBe(10);
    expect(scaleFromLines([measure("paroi", wall)], 1, 2)).toBeNull();
    expect(
      scaleFromLines(
        [
          measure("nombre", mark({ kind: "comptage", points: "5,5 9,9", amount: 2 })),
          measure("surface", mark({ kind: "piece", points: "", amount: 120_000 })),
        ],
        1,
        1,
      ),
    ).toBeNull();
  });
});

describe("parseSlope : pente écrite par l'artisan", () => {
  it("en pour cent ou en degrés", () => {
    expect(parseSlope("30")).toBe(3000);
    expect(parseSlope(" 32,5 % ")).toBe(3250);
    expect(parseSlope("45°")).toBe(10000);
    expect(parseSlope("17 °")).toBe(3057);
  });
  it("vide, nulle ou impossible : rien", () => {
    for (const text of ["", "0", "abc", "-5", "90°", "1200"]) expect(parseSlope(text)).toBeNull();
  });
});

describe("une pièce du relevé, sans tracé", () => {
  const sejour = { id: "p1", name: "Séjour", areaCm2: 426000, perimeterMm: 27000 };
  it("apporte sa surface à un sol, le tour de ses murs à une paroi", () => {
    expect(roomAmount("surface", sejour)).toBe(426000);
    expect(roomAmount("volume", sejour)).toBe(426000);
    expect(roomAmount("paroi", sejour)).toBe(27000);
    expect(roomAmount("longueur", { areaCm2: 426000, perimeterMm: null })).toBeNull();
    expect(roomAmount("nombre", sejour)).toBeNull();
  });
  it("suit le relevé corrigé ; une pièce retirée ou un tracé ne bougent pas", () => {
    const measure: LineMeasure = {
      way: "surface",
      heightMm: null,
      marks: [
        mark({ kind: "piece", name: "Salon", roomId: "p1", points: "", amount: 400000 }),
        mark({ kind: "piece", name: "Cave", roomId: "p9", points: "", amount: 90000 }),
        mark({ name: "Baie", amount: 20000, minus: true }),
      ],
    };
    const after = followRooms(measure, [sejour]);
    expect(after.marks.map((m) => [m.name, m.amount])).toEqual([
      ["Séjour", 426000],
      ["Cave", 90000],
      ["Baie", 20000],
    ]);
    expect(parseLineMeasure(JSON.parse(JSON.stringify(after)))).toEqual(after);
  });
});

describe("parseLineMeasure : mesure enregistrée, relue", () => {
  const saved = {
    way: "paroi",
    heightMm: 2500,
    marks: [mark({ kind: "longueur", name: "Couloir", points: "0,0 10,0", amount: 4200 })],
  };
  it("rend une mesure complète", () => {
    expect(parseLineMeasure(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
  it("garde la pente et les ouvertures ; une valeur abîmée est oubliée", () => {
    const roof = { ...saved, way: "pente", heightMm: null, slopeBp: 3000 };
    expect(parseLineMeasure(roof)).toEqual(roof);
    const wall = { ...saved, openingsCm2: 42500 };
    expect(parseLineMeasure(wall)).toEqual(wall);
    expect(parseLineMeasure({ ...saved, openingsCm2: -3, slopeBp: "30" })).toEqual(saved);
  });
  it("écarte ce qui est abîmé", () => {
    expect(parseLineMeasure(null)).toBeNull();
    expect(parseLineMeasure({ way: "autre", marks: saved.marks })).toBeNull();
    expect(parseLineMeasure({ ...saved, marks: [] })).toBeNull();
    expect(parseLineMeasure({ ...saved, marks: [{ ...saved.marks[0], points: "a" }] })).toBeNull();
  });
});
