import { describe, expect, it } from "vitest";
import { drawBrandQr } from "../src/brand-qr";

/** Grille d'essai : seuls les modules nommés « x,y » sont noirs. */
const grid = (...on: string[]) => {
  const set = new Set(on);
  return (x: number, y: number) => set.has(`${x},${y}`);
};

describe("QR code à la marque", () => {
  it("laisse 4 modules de marge et place les trois yeux", () => {
    const { size, eyes } = drawBrandQr(25, grid(), false);
    expect(size).toBe(33);
    expect(eyes).toEqual([
      [4, 4],
      [22, 4],
      [4, 22],
    ]);
  });

  it("dégage au centre un carré impair, seulement avec le symbole", () => {
    expect(drawBrandQr(25, grid(), false).logo.side).toBe(0);
    const { logo } = drawBrandQr(25, grid(), true);
    expect(logo).toEqual({ at: 14, side: 5 });
    // Le module du centre disparaît sous le symbole, un module voisin du carré reste.
    expect(drawBrandQr(25, grid("12,12"), true).path).toBe("");
    expect(drawBrandQr(25, grid("12,12"), false).path).not.toBe("");
    expect(drawBrandQr(25, grid("9,12"), true).path).not.toBe("");
  });

  it("ne dessine pas les yeux dans le tracé des modules", () => {
    expect(drawBrandQr(25, grid("0,0", "24,3", "6,20"), false).path).toBe("");
  });

  it("arrondit un module seul, et joint deux voisins", () => {
    const alone = drawBrandQr(25, grid("10,10"), false).path;
    expect(alone.match(/a/g)).toHaveLength(4);
    expect(alone.startsWith("M14.5 14")).toBe(true);
    const pair = drawBrandQr(25, grid("10,10", "11,10"), false).path;
    expect(pair.match(/a/g)).toHaveLength(4);
    expect(pair.match(/M/g)).toHaveLength(2);
  });
});
