import { describe, expect, it } from "vitest";
import { TRADE_COLORS } from "@menao/ui-tokens";
import { emblemCell, toolsPlace, toolsTrade } from "./trade-tools";

const seeds = Array.from({ length: 40 }, (_, i) => `chantier-${i}`);

describe("outils du métier à la place de la photo (F-376)", () => {
  it("reconnaît le métier d'après son code ou son libellé", () => {
    expect(toolsTrade("plombier")).toBe("plombier");
    expect(toolsTrade("Plombier / chauffagiste")).toBe("plombier");
    expect(toolsTrade("Couvreur / charpentier")).toBe("couvreur");
    expect(toolsTrade("Jardinier / paysagiste")).toBe("paysagiste");
    expect(toolsTrade("Menuisier / fermetures")).toBe("menuisier");
    expect(toolsTrade("Électricien")).toBe("electricien");
    expect(toolsTrade("chauffagiste")).toBe("plombier");
    expect(toolsTrade("Ramoneur")).toBeNull();
    expect(toolsTrade(null)).toBeNull();
  });

  it("garde le même outil pour le même dossier", () => {
    const box = { width: 56, height: 56 };
    expect(toolsPlace(box, "a1", "one")).toEqual(toolsPlace(box, "a1", "one"));
  });

  it("montre une seule case, entière, dans une vignette carrée", () => {
    const seen = new Set<string>();
    for (const seed of seeds) {
      const p = toolsPlace({ width: 60, height: 60 }, seed, "one");
      expect(p.width).toBe(180);
      expect(p.height).toBe(120);
      expect([0, -60, -120].some((left) => Math.abs(p.left - left) < 0.001)).toBe(true);
      expect([0, -60].some((top) => Math.abs(p.top - top) < 0.001)).toBe(true);
      expect(p.mirror).toBe(false);
      seen.add(`${p.left}/${p.top}`);
    }
    expect(seen.size).toBe(6);
  });

  it("montre l'outil emblématique du métier dans la rangée « Par métier »", () => {
    const box = { width: 60, height: 60 };
    // La prise de l'électricien : deuxième case de la première rangée.
    expect(toolsPlace(box, "x", "one", emblemCell("electricien"))).toMatchObject({
      left: -60,
      top: 0,
    });
    // Les clés du serrurier : dernière case.
    expect(toolsPlace(box, "x", "one", emblemCell("serrurier"))).toMatchObject({
      left: -120,
      top: -60,
    });
    for (const code of Object.keys(TRADE_COLORS)) {
      expect(emblemCell(code)).toBeGreaterThanOrEqual(0);
      expect(emblemCell(code)).toBeLessThan(6);
    }
  });

  it("remplit toujours une couverture, large ou presque carrée", () => {
    for (const seed of seeds) {
      for (const box of [
        { width: 402, height: 120 },
        { width: 370, height: 150 },
        { width: 402, height: 309 },
        { width: 116, height: 180 },
      ]) {
        const p = toolsPlace(box, seed, "cover");
        expect(p.left).toBeLessThanOrEqual(0.001);
        expect(p.top).toBeLessThanOrEqual(0.001);
        expect(p.left + p.width).toBeGreaterThanOrEqual(box.width - 0.001);
        expect(p.top + p.height).toBeGreaterThanOrEqual(box.height - 0.001);
        expect(p.width / p.height).toBeCloseTo(1.5);
      }
    }
  });
});
