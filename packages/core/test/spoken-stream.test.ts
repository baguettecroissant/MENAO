import { describe, expect, it } from "vitest";
import { sayable, textSoFar, unsaid } from "../src/spoken-stream";

describe("textSoFar", () => {
  it("lit le texte pendant qu'il arrive", () => {
    expect(textSoFar('{"texte":"Demain, vous')).toEqual({ text: "Demain, vous", closed: false });
    expect(textSoFar('{"texte": "Fini.", "ouvrir":[')).toEqual({ text: "Fini.", closed: true });
  });
  it("attend la suite d'un caractère coupé en deux", () => {
    expect(textSoFar('{"texte":"Il a dit \\')?.text).toBe("Il a dit ");
    expect(textSoFar('{"texte":"Caf\\u00e')?.text).toBe("Caf");
    expect(textSoFar('{"texte":"Caf\\u00e9 \\"noir\\""')).toEqual({
      text: 'Café "noir"',
      closed: true,
    });
  });
  it("se tait quand le texte ne vient pas en premier", () => {
    expect(textSoFar('{"ouvrir":[')).toBeNull();
    expect(textSoFar('{"tex')).toBeNull();
  });
});

describe("sayable", () => {
  const cut = (text: string, closed = false) => text.slice(0, sayable(text, closed));
  it("s'arrête à la dernière phrase finie", () => {
    expect(cut("C'est noté. Je prév")).toBe("C'est noté.");
    expect(cut("C'est noté.")).toBe("");
    expect(cut("C'est noté.", true)).toBe("C'est noté.");
  });
  it("ne coupe ni un nom ni un nombre", () => {
    expect(cut("Chez M. Fabre, il faut 12.5 sacs")).toBe("");
    expect(cut("Mme. Roux attend. Voulez")).toBe("Mme. Roux attend.");
  });
});

describe("unsaid", () => {
  it("rend la suite, malgré une mise en forme différente", () => {
    expect(
      unsaid(
        "Deux chantiers\u00a0: Roux et Fabre. Le premier à 8 h.",
        "Deux chantiers : Roux et Fabre. ",
      ),
    ).toBe("Le premier à 8 h.");
  });
  it("tout était dit, ou rien", () => {
    expect(unsaid("C'est noté.", "C'est noté.")).toBe("");
    expect(unsaid("C'est noté.", "")).toBe("C'est noté.");
  });
  it("réponse reprise autrement : elle se dit en entier", () => {
    expect(unsaid("Je n'ai pas trouvé Fabre.", "Voici Fabre.")).toBe("Je n'ai pas trouvé Fabre.");
  });
});
