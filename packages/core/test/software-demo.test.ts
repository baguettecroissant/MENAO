import { describe, expect, it } from "vitest";
import { demoFloorArea, demoLinesCents, measureDemoRooms, quadTransform, timedWords } from "../src";

describe("démonstrations de la page du logiciel", () => {
  it("additionne les lignes dictées en centimes entiers", () => {
    expect(demoLinesCents([{ quantity: 1.5, cents: 5500 }])).toBe(8250);
    expect(demoLinesCents([{ quantity: 47.8, cents: 1555 }])).toBe(74329);
  });

  it("relève murs et sol, ouvertures déduites", () => {
    const room = { width: 560, depth: 520, openings: 62_000 };
    expect(demoFloorArea(room)).toBe(29.1);
    expect(measureDemoRooms([room])).toEqual({ walls: 47.8, floor: 29.1 });
    expect(measureDemoRooms([])).toEqual({ walls: 0, floor: 0 });
  });

  it("pose l'écran sur ses quatre coins", () => {
    const corners = [
      [1525, 714],
      [1680, 695],
      [1884, 859],
      [1703, 902],
    ] as const;
    const m = quadTransform(300, 620, corners).slice(9, -1).split(",").map(Number);
    const row = (k: number, x: number, y: number) =>
      (m[k] ?? NaN) * x + (m[k + 4] ?? NaN) * y + (m[k + 12] ?? NaN);
    const screen = [
      [0, 0],
      [300, 0],
      [300, 620],
      [0, 620],
    ] as const;
    corners.forEach(([u, v], i) => {
      const [x, y] = screen[i] ?? [NaN, NaN];
      expect(row(0, x, y) / row(3, x, y)).toBeCloseTo(u, 4);
      expect(row(1, x, y) / row(3, x, y)).toBeCloseTo(v, 4);
    });
  });

  it("lit les mots de l'appel dans l'ordre où ils sont dits", () => {
    expect(timedWords("bonjour !@1.28 C’est@2.42")).toEqual([
      ["bonjour !", 1.28],
      ["C’est", 2.42],
    ]);
  });
});
