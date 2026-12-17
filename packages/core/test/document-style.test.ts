import { describe, expect, it } from "vitest";
import {
  DEFAULT_DOCUMENT_STYLE,
  DOCUMENT_COLORS,
  DOCUMENT_COLOR_KEYS,
  contrastRatio,
  documentStyle,
} from "../src/document-style";

describe("habillage des documents (lot 116)", () => {
  it("six couleurs lisibles à l'impression, sur blanc et en texte blanc sur la couleur", () => {
    expect(DOCUMENT_COLOR_KEYS).toHaveLength(6);
    for (const key of DOCUMENT_COLOR_KEYS) {
      expect(contrastRatio(DOCUMENT_COLORS[key].hex, "#ffffff")).toBeGreaterThanOrEqual(4.5);
      // Le fond pâle reste presque blanc : le texte noir y reste lisible.
      expect(contrastRatio(DOCUMENT_COLORS[key].soft, "#111827")).toBeGreaterThanOrEqual(15);
    }
  });

  it("contraste : blanc sur noir = 21, une couleur sur elle-même = 1", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#4869f6", "#4869f6")).toBe(1);
  });

  it("document d'avant le lot ou valeur inconnue : Classique bleu", () => {
    expect(DEFAULT_DOCUMENT_STYLE).toEqual({ template: "classique", color: "bleu" });
    expect(documentStyle(undefined)).toEqual(DEFAULT_DOCUMENT_STYLE);
    expect(documentStyle(null)).toEqual(DEFAULT_DOCUMENT_STYLE);
    expect(documentStyle({ template: "baroque", color: "fuchsia" })).toEqual(
      DEFAULT_DOCUMENT_STYLE,
    );
    expect(documentStyle({ template: "moderne", color: "marine" })).toEqual({
      template: "moderne",
      color: "marine",
    });
    expect(documentStyle({ template: "compact" })).toEqual({ template: "compact", color: "bleu" });
  });
});
