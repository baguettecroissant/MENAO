import { describe, expect, it } from "vitest";
import {
  CARD_EDGE,
  CARD_MODELS,
  CARD_TRADES_MAX_LENGTH,
  CARD_W,
  cardObject,
  cardPlan,
  cardTextWidth,
  cardTrades,
  fitCardName,
  isCardModel,
} from "../src/business-card";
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

describe("modèles et objets de la carte (F-379)", () => {
  it("un ancien modèle ou une adresse abîmée n'est pas un modèle", () => {
    for (const model of CARD_MODELS) expect(isCardModel(model)).toBe(true);
    for (const value of ["signature", "sourire", "bleu", "label", "", undefined, 3]) {
      expect(isCardModel(value)).toBe(false);
    }
  });

  it("un objet par métier, le casque pour les autres", () => {
    expect(cardObject("plombier")).toBe("plombier");
    expect(cardObject("ramoneur")).toBe("casque");
    expect(cardObject(null)).toBe("casque");
    expect(cardObject(undefined)).toBe("casque");
  });
});

describe("nom de l'entreprise sur la carte (F-379)", () => {
  const box = { width: 232, height: 92, max: 30, min: 15, lines: 3 } as const;
  const fits = (name: string, size: number) => cardTextWidth(name) * size <= box.width + 0.01;

  it("un nom court tient sur une ligne, à la taille maximale", () => {
    expect(fitCardName("JF Plomberie", box)).toEqual({ size: 30, lines: ["JF Plomberie"] });
  });

  it("un nom plus long passe sur deux lignes plutôt que de rapetisser", () => {
    expect(fitCardName("Ferrand Climatisation", box)).toEqual({
      size: 30,
      lines: ["Ferrand", "Climatisation"],
    });
  });

  it("à taille proche, une seule ligne", () => {
    expect(fitCardName("Toitures Azur & Fils", { ...box, width: 270 }).lines).toHaveLength(1);
  });

  it("jamais un petit mot en fin de ligne", () => {
    expect(fitCardName("Menuiserie des Trois Vallées", box).lines).toEqual([
      "Menuiserie",
      "des Trois Vallées",
    ]);
    expect(fitCardName("Atelier de la Baie", { ...box, width: 150 }).lines).toEqual([
      "Atelier",
      "de la Baie",
    ]);
  });

  it("aucune ligne ne déborde, en majuscules comme avec des accents", () => {
    const names = [
      "LAMARE TERRASSEMENT",
      "SOCIÉTÉ MÉDITERRANÉENNE DE RÉNOVATION ET DE PLOMBERIE",
      "Électricité Générale de la Côte d'Azur",
      "Marie-Christine Beauregard-Delacroix",
      "Entreprise générale du bâtiment Benali & Fils",
    ];
    for (const name of names) {
      const { size, lines } = fitCardName(name, box);
      expect(lines.join(" ")).toBe(name);
      expect(size).toBeGreaterThanOrEqual(box.min);
      expect(size * lines.length * 1.02).toBeLessThanOrEqual(box.height + 0.5);
      for (const line of lines) expect(fits(line, size)).toBe(true);
    }
  });

  it("un mot sans fin garde la taille minimale ; un nom vide ne casse rien", () => {
    expect(fitCardName("A".repeat(80), box)).toEqual({ size: 15, lines: ["A".repeat(80)] });
    expect(fitCardName("   ", box)).toEqual({ size: 30, lines: [] });
  });

  it("les espaces en trop disparaissent", () => {
    expect(fitCardName("  JF   Plomberie ", box).lines).toEqual(["JF Plomberie"]);
  });
});

describe("nom tracé comme sur un plan", () => {
  /** La valeur attendue à cette place, ou un test qui échoue clairement. */
  const at = <T>(list: readonly T[], index: number): T => {
    const value = list[index];
    if (value === undefined) throw new Error(`Rien à la place ${index}`);
    return value;
  };

  it("pose une ligne, ses deux traits et la cote sous le nom", () => {
    const plan = cardPlan("JF Plomberie", "Plombier · Climaticien");
    expect(plan.lines.map((line) => line.text)).toEqual(["JF Plomberie"]);
    expect(plan.rules).toHaveLength(2);
    expect(plan.rules[0]).toBeLessThan(plan.dashed);
    expect(plan.dashed).toBeLessThan(at(plan.rules, 1));
    expect(plan.dimension).toBeGreaterThan(at(plan.rules, 1));
    expect(plan.right).toBeCloseTo(CARD_EDGE + at(plan.lines, 0).width);
  });

  it("sur deux lignes, trace les deux et reste dans la carte", () => {
    const plan = cardPlan("Menuiserie Ébénisterie des Trois Vallées et Fils", null);
    expect(plan.lines).toHaveLength(2);
    expect(plan.rules).toHaveLength(4);
    expect(at(plan.lines, 0).baseline).toBeLessThan(at(plan.lines, 1).baseline);
    expect(plan.right).toBeLessThanOrEqual(CARD_W - CARD_EDGE);
  });

  it("élargit la cote quand les métiers sont plus longs que le nom", () => {
    const plan = cardPlan("Noé", "Plaquiste · Climaticien · +2");
    expect(plan.right).toBeGreaterThan(CARD_EDGE + at(plan.lines, 0).width);
  });
});
