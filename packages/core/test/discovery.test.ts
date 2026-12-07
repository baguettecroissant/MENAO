import { describe, expect, it } from "vitest";
import { parseLaunchDraft, passwordStrength } from "../src/discovery";

describe("jauge du mot de passe (F-244)", () => {
  it("moins de 8 caractères : trop court", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("Ab1!xyz")).toBe(0);
  });

  it("8 caractères en minuscules : moyen", () => {
    expect(passwordStrength("abcdefgh")).toBe(1);
  });

  it("un point par critère : longueur, casse mêlée, chiffre ou symbole", () => {
    expect(passwordStrength("abcdefghijkl")).toBe(2);
    expect(passwordStrength("Abcdefgh")).toBe(2);
    expect(passwordStrength("abcdefg1")).toBe(2);
    expect(passwordStrength("Abcdefg!")).toBe(3);
    expect(passwordStrength("Abcdefghijk1")).toBe(4);
  });

  it("lettres accentuées comptées comme minuscules ou majuscules", () => {
    expect(passwordStrength("Éléphant")).toBe(2);
  });
});

describe("projet gardé avant l'ouverture (F-244)", () => {
  it("rien, vide ou illisible : null", () => {
    expect(parseLaunchDraft(null)).toBeNull();
    expect(parseLaunchDraft("")).toBeNull();
    expect(parseLaunchDraft("{")).toBeNull();
    expect(parseLaunchDraft(JSON.stringify({ text: "   " }))).toBeNull();
  });

  it("texte nettoyé, photos bornées, urgence booléenne", () => {
    expect(
      parseLaunchDraft(
        JSON.stringify({ text: " Fuite sous l'évier ", photos: 14.7, urgent: true }),
      ),
    ).toEqual({ text: "Fuite sous l'évier", photos: 10, urgent: true });
    expect(
      parseLaunchDraft(JSON.stringify({ text: "Peinture", photos: -2, urgent: "oui" })),
    ).toEqual({ text: "Peinture", photos: 0, urgent: false });
  });
});
