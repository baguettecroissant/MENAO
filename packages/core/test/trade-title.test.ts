import { describe, expect, it } from "vitest";
import { mainTradeCode, TRADE_FEMININE, tradeTitle, withMainTradeFirst } from "../src/trade-title";

describe("intitulé des métiers (F-270)", () => {
  it("masculin par défaut, féminin au choix de l'artisan", () => {
    const clim = { code: "climaticien", label: "Climaticien" };
    expect(tradeTitle(clim, false)).toBe("Climaticien");
    expect(tradeTitle(clim, null)).toBe("Climaticien");
    expect(tradeTitle(clim, true)).toBe("Climaticienne");
    expect(tradeTitle({ code: "plombier", label: "Plombier" }, true)).toBe("Plombière");
    expect(tradeTitle({ code: "peintre", label: "Peintre" }, true)).toBe("Peintre");
  });

  it("un code inconnu garde l'intitulé de la base", () => {
    expect(tradeTitle({ code: "vitrier", label: "Vitrier" }, true)).toBe("Vitrier");
  });

  it("les 15 métiers ont un féminin", () => {
    expect(Object.keys(TRADE_FEMININE)).toHaveLength(15);
  });
});

describe("métier principal (F-270)", () => {
  const trades = [
    { code: "electricien", label: "Électricien" },
    { code: "plombier", label: "Plombier" },
    { code: "climaticien", label: "Climaticien" },
  ];

  it("le choix de l'artisan, sinon le premier métier", () => {
    expect(mainTradeCode(["plombier", "climaticien"], "climaticien")).toBe("climaticien");
    expect(mainTradeCode(["plombier", "climaticien"], null)).toBe("plombier");
    expect(mainTradeCode(["plombier"], "macon")).toBe("plombier");
    expect(mainTradeCode([], "macon")).toBeNull();
  });

  it("met le principal en tête sans changer l'ordre des autres", () => {
    expect(withMainTradeFirst(trades, "climaticien").map((t) => t.code)).toEqual([
      "climaticien",
      "electricien",
      "plombier",
    ]);
    expect(withMainTradeFirst(trades, null).map((t) => t.code)).toEqual([
      "electricien",
      "plombier",
      "climaticien",
    ]);
  });
});
