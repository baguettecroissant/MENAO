import { describe, expect, it } from "vitest";
import { pencilStroke, SCRIBBLE, TICK, UNDERLINE } from "./pencil-strokes";

describe("pencilStroke", () => {
  it("mesure une ligne droite et rend ses points", () => {
    const line = pencilStroke("M0 0C10 0 20 0 30 0");
    expect(line.length).toBeCloseTo(30);
    expect(line.at(0)).toEqual({ x: 0, y: 0 });
    expect(line.at(0.5).x).toBeCloseTo(15);
    expect(line.at(1).x).toBeCloseTo(30);
  });
  it("lit les nombres collés et les courbes relatives", () => {
    const end = pencilStroke("M3.0 16.8c1.4-2.4 2.2-4.8 2.7-6.2c-.7 3.7-2 9-2.7 12.1").at(1);
    expect(end.x).toBeCloseTo(3);
    expect(end.y).toBeCloseTo(22.7);
  });
  it("garde chaque trait dans son cadre", () => {
    expect(UNDERLINE.at(1)).toEqual({ x: 99, y: 3.6 });
    expect(TICK.at(1).x).toBeCloseTo(21);
    for (const word of SCRIBBLE) {
      expect(word.length).toBeGreaterThan(20);
      for (const p of [0, 0.3, 0.7, 1]) {
        expect(word.at(p).x).toBeLessThan(150);
        expect(word.at(p).y).toBeLessThan(26);
      }
    }
  });
});
