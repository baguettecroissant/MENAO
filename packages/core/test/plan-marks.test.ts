import { describe, expect, it } from "vitest";
import {
  type MarkedRoom,
  type MarkedWork,
  savedMarks,
  scaleFromMarks,
  type StoredMark,
} from "../src";

// F-399 (ADR 0568) : relire les mesures prises à la main. Plan inventé, 1 px = 10 mm.
const surface = (name: string, points = "0,0 400,0 400,300 0,300"): StoredMark => ({
  kind: "surface",
  name,
  file: 1,
  page: 1,
  points,
});
const room = (id: string, name: string, over: Partial<MarkedRoom> = {}): MarkedRoom => ({
  id,
  name,
  areaCm2: 120_000,
  perimeterMm: 14_000,
  source: "trace",
  ...over,
});
const work = (name: string, over: Partial<MarkedWork> = {}): MarkedWork => ({
  name,
  kind: "lineaire",
  quantityMilli: 5000,
  source: "trace",
  tradeCode: "plaquiste",
  file: 1,
  page: 1,
  ...over,
});

describe("savedMarks", () => {
  it("retrouve la pièce tracée, avec sa valeur du relevé", () => {
    expect(
      savedMarks({ marks: [surface("Bureau")], rooms: [room("a", "Bureau")], works: [] }),
    ).toEqual([
      {
        key: "trace-0",
        kind: "surface",
        name: "Bureau",
        file: 1,
        page: 1,
        points: [
          { x: 0, y: 0 },
          { x: 400, y: 0 },
          { x: 400, y: 300 },
          { x: 0, y: 300 },
        ],
        roomId: "a",
        tradeCode: null,
        measure: { kind: "surface", areaCm2: 120_000, perimeterMm: 14_000 },
        traced: true,
      },
    ]);
  });

  it("un contour corrigé remplace le précédent", () => {
    const marks = [surface("Bureau"), surface("Bureau", "0,0 500,0 500,300 0,300")];
    const got = savedMarks({ marks, rooms: [room("a", "Bureau")], works: [] });
    expect(got.map((m) => m.key)).toEqual(["trace-1"]);
  });

  it("pièce ou ouvrage retiré du relevé : son tracé ne s'affiche plus", () => {
    const line: StoredMark = { ...surface("Cloison"), kind: "longueur", points: "0,0 500,0" };
    expect(savedMarks({ marks: [surface("Bureau"), line], rooms: [], works: [] })).toEqual([]);
  });

  it("deux pièces du même nom : tracées, sans dire laquelle est laquelle", () => {
    const marks = [surface("WC"), surface("WC", "500,0 700,0 700,300 500,300")];
    const got = savedMarks({ marks, rooms: [room("a", "WC"), room("b", "WC")], works: [] });
    expect(got.map((m) => [m.roomId, m.measure])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it("longueurs et comptages du même nom suivent l'ordre des ouvrages", () => {
    const line: StoredMark = { ...surface("Cloison"), kind: "longueur", points: "0,0 500,0" };
    const count: StoredMark = { ...surface("Spots"), kind: "comptage", points: "1,1 2,2 3,3" };
    const got = savedMarks({
      marks: [line, count, { ...line, points: "0,0 0,200" }],
      rooms: [],
      works: [
        work("Cloison"),
        work("Spots", { kind: "nombre", quantityMilli: 3000 }),
        work("Cloison", { quantityMilli: 2000 }),
      ],
    });
    expect(got.map((m) => m.measure)).toEqual([
      { kind: "longueur", lengthMm: 5000 },
      { kind: "comptage", count: 3 },
      { kind: "longueur", lengthMm: 2000 },
    ]);
  });

  it("un des deux ouvrages retiré : les tracés restent, sans valeur", () => {
    const line: StoredMark = { ...surface("Cloison"), kind: "longueur", points: "0,0 500,0" };
    const got = savedMarks({ marks: [line, line], rooms: [], works: [work("Cloison")] });
    expect(got.map((m) => m.measure)).toEqual([null, null]);
  });
});

describe("scaleFromMarks", () => {
  const read = (rooms: MarkedRoom[], works: MarkedWork[] = []) =>
    savedMarks({
      marks: [surface("Bureau"), { ...surface("Cloison"), kind: "longueur", points: "0,0 500,0" }],
      rooms,
      works,
    });

  it("reprend l'échelle du plus long tracé de la page", () => {
    expect(scaleFromMarks(read([room("a", "Bureau")], [work("Cloison")]), 1, 1)).toBe(10);
  });

  it("rien sur une autre page, ni d'une valeur changée depuis", () => {
    expect(scaleFromMarks(read([room("a", "Bureau")]), 1, 2)).toBeNull();
    expect(scaleFromMarks(read([room("a", "Bureau", { source: "saisi" })]), 1, 1)).toBeNull();
  });
});
