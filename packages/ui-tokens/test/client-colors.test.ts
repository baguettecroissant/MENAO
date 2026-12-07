import { describe, expect, it } from "vitest";
import {
  CLIENT_NAV_COLORS,
  DEFAULT_TRADE_COLOR,
  STAGE_COLORS,
  TRADE_COLORS,
  contrastRatio,
  tradeColor,
} from "../src";

describe("couleurs de l'espace du particulier (lot 96)", () => {
  it("texte lisible sur fond doux (AA, 4,5:1) pour chaque métier et chaque rubrique", () => {
    for (const [name, c] of Object.entries({ ...TRADE_COLORS, ...CLIENT_NAV_COLORS })) {
      expect(contrastRatio(c.fg, c.bg), name).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("métier inconnu : couleur de la marque", () => {
    expect(tradeColor("inconnu")).toBe(DEFAULT_TRADE_COLOR);
    expect(tradeColor(null)).toBe(DEFAULT_TRADE_COLOR);
    expect(tradeColor("plombier")).toBe(TRADE_COLORS.plombier);
  });
});

describe("couleurs des étapes du chantier (lots 101-102)", () => {
  it("une couleur par étape de l'artisan, texte lisible sur fond doux (AA)", () => {
    expect(Object.keys(STAGE_COLORS)).toEqual([
      "visite",
      "devis",
      "signe",
      "travaux",
      "reception",
      "clos",
    ]);
    for (const [name, c] of Object.entries(STAGE_COLORS)) {
      expect(contrastRatio(c.fg, c.bg), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});
