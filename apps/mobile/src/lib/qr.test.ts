import { describe, expect, it } from "vitest";
import { brandQr } from "./qr";

const URL = "https://menao.fr/artisans/julien-exemple";

describe("QR code d'une adresse", () => {
  it("donne un carré valide, avec 4 modules de marge de chaque côté", () => {
    const { size, path } = brandQr("https://menao.fr/p/pjhfnxvm/pro");
    // Côté d'un QR code valide (21, 25, 29… modules), plus les marges.
    expect((size - 8 - 21) % 4).toBe(0);
    expect(size - 8).toBeGreaterThanOrEqual(21);
    // Aucun module dans la marge.
    const starts = [...path.matchAll(/M([\d.]+) ([\d.]+)/g)];
    expect(starts.length).toBeGreaterThan(100);
    const xs = starts.flatMap((m) => [Number(m[1]), Number(m[2])]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(4);
    expect(Math.max(...xs)).toBeLessThan(size - 4);
  });

  it("change avec l'adresse et reste stable pour la même adresse", () => {
    expect(brandQr(URL)).toEqual(brandQr(URL));
    expect(brandQr("https://menao.fr/artisans/autre").path).not.toBe(brandQr(URL).path);
  });

  it("a des modules plus gros sans le symbole", () => {
    const small = brandQr(URL, { symbol: false });
    expect(small.logo.side).toBe(0);
    expect(small.size).toBeLessThan(brandQr(URL).size);
  });
});
