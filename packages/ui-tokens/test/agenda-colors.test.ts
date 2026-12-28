import { describe, expect, it } from "vitest";
import { AGENDA_COLORS, WORKS_COLORS, contrastRatio } from "../src";

describe("couleurs de l'agenda (F-450)", () => {
  it("texte lisible sur le fond doux de chaque carte (AA, 4,5:1)", () => {
    for (const [name, c] of Object.entries(AGENDA_COLORS)) {
      expect(contrastRatio(c.fg, c.bg), name).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio("#111728", c.bg), name).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio("#4a5263", c.bg), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("dates des chantiers lisibles sur la carte et sur leur barre", () => {
    for (const [name, c] of Object.entries(WORKS_COLORS)) {
      expect(contrastRatio(c.ink, "#ffffff"), name).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c.ink, c.soft), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});
