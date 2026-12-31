import { describe, expect, it } from "vitest";
import { fitWithin, uploadId } from "./uploads";

// Format exigé par process-upload pour le fichier déposé dans « uploads/<user_id>/<uuid> ».
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("taille des photos envoyées", () => {
  it("réduit le côté le plus long à 2 000 px en gardant les proportions", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: 2000 });
    expect(fitWithin(5000, 1000)).toEqual({ width: 2000, height: 400 });
  });

  it("laisse telle quelle une photo déjà assez petite", () => {
    expect(fitWithin(2000, 1500)).toBeNull();
    expect(fitWithin(800, 600)).toBeNull();
  });
});

describe("nom du fichier déposé", () => {
  it("est un UUID v4 accepté par process-upload", () => {
    expect(uploadId()).toMatch(UUID);
  });

  it("reste un UUID v4 sans crypto.randomUUID (Hermes)", () => {
    for (const value of [0, 0.5, 0.999999]) {
      const id = uploadId(() => value);
      expect(id).toMatch(UUID);
      expect(id[14]).toBe("4");
      expect("89ab").toContain(id[19]);
    }
  });

  it("change à chaque envoi", () => {
    expect(uploadId(Math.random)).not.toBe(uploadId(Math.random));
  });
});
