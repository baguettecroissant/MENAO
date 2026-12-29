import { describe, expect, it } from "vitest";
import { DICTATION_VOCABULARY, spellMenao, spellMenaoIn } from "../src/index";

describe("le nom MENAO dans un texte dicté (F-458)", () => {
  it.each([
    "Ménahaut",
    "Ménao",
    "Menao",
    "menao",
    "Ménaho",
    "Ménahau",
    "Mennao",
    "Mainao",
    "Meynao",
    "Mé nao",
    "Mé-nao",
    "Mes nao",
    "Mais nao",
    "Ména O",
    "Menaô",
    "Manao",
    "MENAO",
  ])("%s", (heard) => {
    expect(spellMenao(`Un client extérieur à ${heard}, à Nice.`)).toBe(
      "Un client extérieur à MENAO, à Nice.",
    );
    expect(spellMenao(heard)).toBe("MENAO");
  });

  it.each([
    "Le meneau de la fenêtre",
    "Monsieur Ménaut et Madame Ménault",
    "Le ménage est fait",
    "Il mena au chantier, puis il mena haut la main",
    "Rendez-vous à Monaco",
    "Un client de Manaus",
    "Mes naos",
    "Ça m'a mené au bout",
  ])("ne touche pas « %s »", (text) => expect(spellMenao(text)).toBe(text));

  it("garde les adresses en minuscules, sans accent", () => {
    expect(spellMenao("Va sur ménao.fr ou écris à contact@menao.fr")).toBe(
      "Va sur menao.fr ou écris à contact@menao.fr",
    );
    expect(spellMenao("https://www.menao.fr/pro")).toBe("https://www.menao.fr/pro");
    expect(spellMenao("Je paye Ménao. Franchement, c'est bien.")).toBe(
      "Je paye MENAO. Franchement, c'est bien.",
    );
  });

  it("dans une valeur entière, sans toucher aux nombres", () => {
    expect(
      spellMenaoIn({ titre: "Client Ménahaut", lignes: [{ nom: "Ménao", n: 2 }], x: null }),
    ).toEqual({ titre: "Client MENAO", lignes: [{ nom: "MENAO", n: 2 }], x: null });
  });

  it("laisse le code « menao » d'une origine, sinon le prix perd la sienne", () => {
    const cost = { position: 1, origin: { source: "menao", priceRef: "Ouvrage ménao" } };
    expect(spellMenaoIn(cost)).toEqual({
      position: 1,
      origin: { source: "menao", priceRef: "Ouvrage MENAO" },
    });
  });

  it("le vocabulaire commence par le nom et reste court", () => {
    expect(DICTATION_VOCABULARY[0]).toBe("MENAO");
    expect(DICTATION_VOCABULARY.length).toBeLessThanOrEqual(80);
    expect(new Set(DICTATION_VOCABULARY).size).toBe(DICTATION_VOCABULARY.length);
  });
});
