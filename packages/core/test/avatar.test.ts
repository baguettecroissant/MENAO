import { describe, expect, it } from "vitest";
import {
  LOGO_IMAGE_PREFIX,
  isLogoImagePath,
  isTradeImageChoice,
  logoImageName,
  tradeImageChoices,
  tradeImageName,
  tradeImageOf,
} from "../src/avatar";

describe("image de la fiche : logo reconnu à son nom de fichier", () => {
  it("nomme le fichier d'un logo avec le préfixe", () => {
    expect(logoImageName("abc.png")).toBe(`${LOGO_IMAGE_PREFIX}abc.png`);
  });

  it("reconnaît un logo dans un chemin de stockage", () => {
    expect(isLogoImagePath("user-1/logo-abc.png")).toBe(true);
    expect(isLogoImagePath("user-1/abc.jpg")).toBe(false);
  });

  it("reconnaît un logo dans une adresse publique, paramètres compris", () => {
    const base = "https://x.supabase.co/storage/v1/object/public/avatars/user-1";
    expect(isLogoImagePath(`${base}/logo-abc.png?v=2`)).toBe(true);
    expect(isLogoImagePath(`${base}/abc.png`)).toBe(false);
  });

  it("ne se fie qu'au nom du fichier, pas aux dossiers", () => {
    expect(isLogoImagePath("logo-user/abc.png")).toBe(false);
  });

  it("accepte l'absence d'image", () => {
    expect(isLogoImagePath(null)).toBe(false);
    expect(isLogoImagePath(undefined)).toBe(false);
    expect(isLogoImagePath("")).toBe(false);
  });
});

describe("image de son métier (F-471)", () => {
  it("propose cinq images par métier, aucune pour un métier inconnu", () => {
    expect(tradeImageChoices("plombier")).toEqual([
      "plombier-1",
      "plombier-2",
      "plombier-3",
      "plombier-4",
      "plombier-5",
    ]);
    expect(tradeImageChoices("astronaute")).toEqual([]);
    expect(tradeImageChoices(null)).toEqual([]);
  });

  it("n'accepte que les images proposées", () => {
    expect(isTradeImageChoice("macon-5")).toBe(true);
    for (const value of ["macon-6", "macon-0", "macon", "../macon-1", "astronaute-1", 3, null])
      expect(isTradeImageChoice(value)).toBe(false);
  });

  it("reconnaît l'image choisie à son nom de fichier", () => {
    const name = tradeImageName("macon-2", "0b1c-9.jpg");
    expect(tradeImageOf(`user-1/${name}`)).toBe("macon-2");
    expect(tradeImageOf(`https://x.supabase.co/avatars/user-1/${name}?v=1`)).toBe("macon-2");
    expect(isLogoImagePath(name)).toBe(false);
    expect(tradeImageOf("user-1/abc.jpg")).toBeNull();
    expect(tradeImageOf("user-1/logo-abc.png")).toBeNull();
    expect(tradeImageOf(null)).toBeNull();
  });
});
