import { describe, expect, it } from "vitest";
import { createSignedUrlCache } from "./signed-url-cache";

describe("liens signés gardés en mémoire (F-268)", () => {
  it("reprend le même lien tant qu'il reste valable", () => {
    const cache = createSignedUrlCache();
    cache.set("chantier-photos", "c/1.jpg", "https://lien/1", 0);
    expect(cache.get("chantier-photos", "c/1.jpg", 30 * 60_000)).toBe("https://lien/1");
    // Autre espace de stockage : pas le même fichier.
    expect(cache.get("project-photos", "c/1.jpg", 0)).toBeNull();
  });

  it("redemande un lien qui expire bientôt", () => {
    const cache = createSignedUrlCache();
    cache.set("chantier-photos", "c/1.jpg", "https://lien/1", 0);
    expect(cache.get("chantier-photos", "c/1.jpg", 55 * 60_000)).toBeNull();
    expect(cache.get("chantier-photos", "c/1.jpg", 0)).toBeNull();
  });
});
