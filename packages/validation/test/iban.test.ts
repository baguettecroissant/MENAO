import { describe, expect, it } from "vitest";
import { formatIban, ibanSchema, isValidIban, normalizeIban } from "../src";

describe("IBAN de l'artisan (lot 113)", () => {
  it("clé de contrôle modulo 97", () => {
    expect(isValidIban("FR7630006000011234567890189")).toBe(true);
    expect(isValidIban("fr76 3000 6000 0112 3456 7890 189")).toBe(true);
    expect(isValidIban("DE89370400440532013000")).toBe(true);
    expect(isValidIban("FR7630006000011234567890188")).toBe(false);
    expect(isValidIban("FR76")).toBe(false);
    expect(isValidIban("")).toBe(false);
  });

  it("forme enregistrée et affichage par quatre", () => {
    expect(normalizeIban(" fr76-3000 6000 ")).toBe("FR7630006000");
    expect(formatIban("FR7630006000011234567890189")).toBe("FR76 3000 6000 0112 3456 7890 189");
  });

  it("champ : vide = retiré, invalide = refusé", () => {
    expect(ibanSchema.parse("  ")).toBeNull();
    expect(ibanSchema.parse("fr76 3000 6000 0112 3456 7890 189")).toBe(
      "FR7630006000011234567890189",
    );
    expect(ibanSchema.safeParse("FR7630006000011234567890188").success).toBe(false);
  });
});
