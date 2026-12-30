import { describe, expect, it } from "vitest";
import {
  addressFromText,
  letterExcerpt,
  letterPayload,
  matchLetters,
  parseLetters,
} from "../src/letters";

const row = {
  id: "l1",
  recipient: "Assurances de l'Été",
  address: ["12 avenue de l'Exemple", "06000 Nice"],
  subject: "Dégât des eaux",
  body: "Madame, Monsieur,\n\nUne évacuation a cédé.",
  dated: "2026-12-31",
  chantier_id: "c1",
  client_id: null,
  updated_at: "2026-12-31T08:00:00Z",
};

describe("courriers à en-tête (F-489)", () => {
  const letters = parseLetters([row, { id: 3 }, null]);
  it("lit ce que la base rend et laisse le reste", () => {
    expect(letters).toHaveLength(1);
    expect(letters[0]).toMatchObject({ chantierId: "c1", clientId: null, dated: "2026-12-31" });
    expect(parseLetters(null)).toEqual([]);
  });
  it("retrouve un courrier sans accent ni majuscule", () => {
    expect(matchLetters(letters, "ete degat")).toHaveLength(1);
    expect(matchLetters(letters, "syndic")).toHaveLength(0);
  });
  it("montre la première phrase utile", () => {
    expect(letterExcerpt(row.body)).toBe("Une évacuation a cédé.");
    expect(letterExcerpt("Bonjour,")).toBe("Bonjour,");
  });
  it("prépare l'enregistrement", () => {
    expect(addressFromText(" 1 rue A \n\n06000 Nice\n")).toEqual(["1 rue A", "06000 Nice"]);
    const [letter] = letters;
    if (!letter) throw new Error("aucun courrier");
    expect(letterPayload(letter)).toMatchObject({ id: "l1", chantier_id: "c1", le: "2026-12-31" });
    expect(letterPayload({ ...letter, id: null, chantierId: null })).not.toHaveProperty("id");
  });
});
