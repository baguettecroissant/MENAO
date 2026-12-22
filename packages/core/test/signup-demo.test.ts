import { describe, expect, it } from "vitest";
import { GUIDE_ORDER } from "../src/onboarding-guide";
import {
  SIGNUP_DEMO_START,
  chooseSignupDemoPlan,
  fillSignupDemo,
  parseSignupDemo,
  serializeSignupDemo,
  signupDemoAllowed,
} from "../src/signup-demo";

describe("inscription de démonstration (F-339)", () => {
  it("garde les étapes remplies et la formule d'un écran à l'autre", () => {
    const demo = fillSignupDemo(fillSignupDemo(SIGNUP_DEMO_START, "metiers"), "entreprise");
    expect(demo.filled).toEqual(["entreprise", "metiers"]);
    expect(serializeSignupDemo(demo)).toBe("1.entreprise-metiers.premium.mensuel.prelevement");
    expect(parseSignupDemo(serializeSignupDemo(demo))).toEqual(demo);
    expect(parseSignupDemo(serializeSignupDemo(SIGNUP_DEMO_START))).toEqual(SIGNUP_DEMO_START);
  });

  it("remplir deux fois la même étape ne change rien", () => {
    const once = fillSignupDemo(SIGNUP_DEMO_START, "kbis");
    expect(fillSignupDemo(once, "kbis")).toEqual(once);
    const all = GUIDE_ORDER.reduce(fillSignupDemo, SIGNUP_DEMO_START);
    expect(all.filled).toEqual(GUIDE_ORDER);
  });

  it("ignore un cookie absent ou abîmé", () => {
    expect(parseSignupDemo(undefined)).toBeNull();
    expect(parseSignupDemo("")).toBeNull();
    expect(parseSignupDemo("oui")).toBeNull();
    expect(parseSignupDemo("2.entreprise.premium.mensuel.prelevement")).toBeNull();
    expect(parseSignupDemo("1.<script>-kbis-inconnu.PREMIUM;.siècle.or")).toEqual({
      ...SIGNUP_DEMO_START,
      filled: ["kbis"],
    });
  });

  it("reprend la formule choisie dans le contrat", () => {
    expect(
      chooseSignupDemoPlan(SIGNUP_DEMO_START, { plan: "base", period: "annuel", method: "carte" }),
    ).toEqual({ filled: [], plan: "base", period: "annuel", method: "carte" });
    expect(
      chooseSignupDemoPlan(SIGNUP_DEMO_START, { plan: null, period: null, method: null }),
    ).toEqual(SIGNUP_DEMO_START);
  });

  it("n'est ouverte qu'aux commerciaux et à l'équipe", () => {
    expect(["commercial", "admin", "support"].every(signupDemoAllowed)).toBe(true);
    expect(["artisan", "artisan_en_attente", "particulier", null].some(signupDemoAllowed)).toBe(
      false,
    );
  });
});
