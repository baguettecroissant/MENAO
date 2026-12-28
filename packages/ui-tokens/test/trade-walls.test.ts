import { describe, expect, it } from "vitest";
import { tradeWall, tradeWallHex } from "../src";

describe("tradeWall", () => {
  it("donne la couleur du mur de chaque métier", () => {
    expect(tradeWall("plombier")).toBe("242 156 134");
    expect(tradeWallHex("plombier")).toBe("#f29c86");
  });
  it("garde l'enduit clair pour un métier inconnu ou absent", () => {
    expect(tradeWall(null)).toBe("243 218 180");
    expect(tradeWallHex("autre")).toBe("#f3dab4");
  });
});
