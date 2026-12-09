import { describe, expect, it } from "vitest";
import { CARD_TRADES_MAX_LENGTH, cardTrades } from "../src/business-card";
import { REFERRAL_MONTHS_PER_YEAR, REFERRAL_STEPS, REFERRAL_TEXTS } from "../src/referral";

describe("métiers de la carte de visite (test de A à Z, point 131)", () => {
  it("tous les métiers, dans l'ordre de la fiche", () => {
    expect(cardTrades(["Climaticien", "Plaquiste"])).toBe("Climaticien · Plaquiste");
    expect(cardTrades(["Plombier"])).toBe("Plombier");
  });

  it("sans doublon ni vide ; rien sans métier", () => {
    expect(cardTrades([" Plaquiste ", "plaquiste", "", "Peintre"])).toBe("Plaquiste · Peintre");
    expect(cardTrades([])).toBeNull();
    expect(cardTrades(["  "])).toBeNull();
  });

  it("trop long pour la ligne : les premiers qui tiennent, puis « +N »", () => {
    const labels = ["Climaticien", "Plaquiste", "Électricien", "Peintre"];
    const line = cardTrades(labels);
    expect(line).toBe("Climaticien · Plaquiste · +2");
    expect(line?.length ?? 0).toBeLessThanOrEqual(CARD_TRADES_MAX_LENGTH);
    // Un seul métier très long reste entier : la carte le coupe.
    const long = "Installateur de pompes à chaleur air-eau";
    expect(cardTrades([long])).toBe(long);
    expect(cardTrades([long, "Plombier"], 20)).toBe(`${long} · +1`);
  });
});

describe("textes du parrainage communs au site et à l'application (point 134)", () => {
  it("l'avantage cite le plafond annuel", () => {
    expect(REFERRAL_TEXTS.advantage).toContain(`jusqu'à ${REFERRAL_MONTHS_PER_YEAR} par an`);
  });

  it("une étiquette par étape du filleul", () => {
    expect(Object.keys(REFERRAL_TEXTS.steps).sort()).toEqual([...REFERRAL_STEPS].sort());
  });
});
