import { describe, expect, it } from "vitest";
import { evaluateExpression } from "../src/plan-chat-calc";

describe("evaluateExpression", () => {
  it("calcule les quatre opérations, les parenthèses et les virgules", () => {
    expect(evaluateExpression("(7,58 + 7,58 + 3 + 3,62) * 2,5")).toEqual({
      ok: true,
      value: 54.45,
    });
    expect(evaluateExpression("54,45 × 2 ÷ 3")).toEqual({ ok: true, value: 36.3 });
    expect(evaluateExpression("-2 + 10 / 4")).toEqual({ ok: true, value: 0.5 });
  });

  it("remplace les valeurs nommées lues sur le plan", () => {
    expect(evaluateExpression("longueur * hauteur", { longueur: 7.58, hauteur: 2.5 })).toEqual({
      ok: true,
      value: 18.95,
    });
    expect(evaluateExpression("longueur * 2", {})).toEqual({ ok: false, error: "inconnu" });
  });

  it("connaît la racine, les angles en degrés, pi et l'arrondi au-dessus (F-408)", () => {
    expect(evaluateExpression("racine(3 * 3 + 4 * 4)")).toEqual({ ok: true, value: 5 });
    expect(evaluateExpression("Racine(a)", { a: 2.25 })).toEqual({ ok: true, value: 1.5 });
    expect(evaluateExpression("10 / cos(60)")).toEqual({ ok: true, value: 20 });
    expect(evaluateExpression("100 * tan(45) + sin(30)")).toEqual({ ok: true, value: 100.5 });
    expect(evaluateExpression("arrondi_sup(283,5 / 25)")).toEqual({ ok: true, value: 12 });
    expect(evaluateExpression("arrondi_sup(0,3 / 0,1)")).toEqual({ ok: true, value: 3 });
    expect(evaluateExpression("2 * pi")).toEqual({ ok: true, value: 6.283185307 });
    expect(evaluateExpression("racine(-1)")).toEqual({ ok: false, error: "syntaxe" });
    expect(evaluateExpression("racine 4")).toEqual({ ok: false, error: "inconnu" });
    expect(evaluateExpression("tan(90)")).toEqual({ ok: false, error: "division" });
  });

  it("refuse tout ce qui n'est pas un calcul", () => {
    expect(evaluateExpression("1 / 0")).toEqual({ ok: false, error: "division" });
    expect(evaluateExpression("2 ** 3")).toEqual({ ok: false, error: "syntaxe" });
    expect(evaluateExpression("alert(1)")).toEqual({ ok: false, error: "syntaxe" });
    expect(evaluateExpression("(1 + 2")).toEqual({ ok: false, error: "syntaxe" });
    expect(evaluateExpression("")).toEqual({ ok: false, error: "syntaxe" });
    expect(evaluateExpression("1+".repeat(200) + "1")).toEqual({ ok: false, error: "syntaxe" });
  });
});
