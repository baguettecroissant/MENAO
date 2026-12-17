import { describe, expect, it } from "vitest";
import { centsToEurosInput, eurosToCents, vatSettingsSchema } from "../src";

const base = { regime: "reel_simplifie", debits: false, immatriculation: "", capital: "" };

describe("« Ma TVA » (lot 118)", () => {
  it("euros saisis en centimes entiers", () => {
    expect(eurosToCents("1500")).toBe(150_000);
    expect(eurosToCents("1 500")).toBe(150_000);
    expect(eurosToCents("7500,5")).toBe(750_050);
    expect(eurosToCents("10 000.05 €")).toBe(1_000_005);
    expect(eurosToCents("0")).toBe(0);
    expect(eurosToCents("12,345")).toBeUndefined();
    expect(eurosToCents("-5")).toBeUndefined();
    expect(eurosToCents("abc")).toBeUndefined();
    expect(eurosToCents("")).toBeUndefined();
  });

  it("centimes vers la saisie, aller-retour", () => {
    expect(centsToEurosInput(150_000)).toBe("1500");
    expect(centsToEurosInput(750_050)).toBe("7500,50");
    expect(centsToEurosInput(5)).toBe("0,05");
    expect(centsToEurosInput(null)).toBe("");
    expect(eurosToCents(centsToEurosInput(1_000_005))).toBe(1_000_005);
  });

  it("formulaire complet : immatriculation nettoyée, capital en centimes", () => {
    expect(
      vatSettingsSchema.parse({
        ...base,
        regime: "reel_normal",
        debits: true,
        immatriculation: "  RCS Nice 912 345 678 ",
        capital: "1 000",
      }),
    ).toEqual({
      regime: "reel_normal",
      debits: true,
      immatriculation: "RCS Nice 912 345 678",
      capital: 100_000,
    });
  });

  it("champs facultatifs vides : null", () => {
    expect(vatSettingsSchema.parse(base)).toEqual({
      regime: "reel_simplifie",
      debits: false,
      immatriculation: null,
      capital: null,
    });
  });

  it("refuse un régime inconnu, les débits en franchise, une immatriculation ou un capital invalides", () => {
    expect(vatSettingsSchema.safeParse({ ...base, regime: "micro" }).success).toBe(false);
    expect(vatSettingsSchema.safeParse({ ...base, regime: "franchise" }).success).toBe(true);
    const debits = vatSettingsSchema.safeParse({ ...base, regime: "franchise", debits: true });
    expect(debits.success).toBe(false);
    expect(debits.error?.issues[0]?.path).toEqual(["debits"]);
    expect(vatSettingsSchema.safeParse({ ...base, immatriculation: "RM" }).success).toBe(false);
    expect(vatSettingsSchema.safeParse({ ...base, immatriculation: "x".repeat(121) }).success).toBe(
      false,
    );
    expect(vatSettingsSchema.safeParse({ ...base, capital: "mille" }).success).toBe(false);
    expect(vatSettingsSchema.safeParse({ ...base, capital: "1000000001" }).success).toBe(false);
    expect(vatSettingsSchema.safeParse({ ...base, capital: "1000000000" }).success).toBe(true);
  });
});
