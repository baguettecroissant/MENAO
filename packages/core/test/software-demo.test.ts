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
    const at = (x: number, y: number) => {
      const w = m[3]! * x + m[7]! * y + m[15]!;
      return [(m[0]! * x + m[4]! * y + m[12]!) / w, (m[1]! * x + m[5]! * y + m[13]!) / w];
    };
    [at(0, 0), at(300, 0), at(300, 620), at(0, 620)].forEach(([x, y], i) => {
      expect(x).toBeCloseTo(corners[i]![0], 4);
      expect(y).toBeCloseTo(corners[i]![1], 4);
    });
  });

  it("lit les mots de l'appel dans l'ordre où ils sont dits", () => {
    expect(timedWords("bonjour !@1.28 C’est@2.42")).toEqual([
      ["bonjour !", 1.28],
      ["C’est", 2.42],
    ]);
  });
});
