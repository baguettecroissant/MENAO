import { GUIDE_ORDER, isGuideStepKey, type GuideStepKey } from "./onboarding-guide";
import { isRole, isTeam } from "./roles";
import type { BillingPeriod, SubscriptionPaymentMethod } from "./plans";

/**
 * Inscription de démonstration (F-339, ADR 0522) : un commercial ou l'équipe déroule les vrais
 * écrans de l'inscription avec une entreprise fictive. Son état tient dans un cookie : les étapes
 * remplies et la formule choisie. Rien n'est lu ni écrit en base.
 */
export type SignupDemo = {
  /** Étapes remplies avec l'exemple, dans l'ordre du parcours. */
  filled: GuideStepKey[];
  plan: string;
  period: BillingPeriod;
  method: SubscriptionPaymentMethod;
};

/** Au départ : rien de rempli, la formule Premium déjà choisie, payée par prélèvement. */
export const SIGNUP_DEMO_START: SignupDemo = {
  filled: [],
  plan: "premium",
  period: "mensuel",
  method: "prelevement",
};

const VERSION = "1";
const isPlan = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z]{1,20}$/.test(value);

/** `1.entreprise-metiers.premium.mensuel.prelevement` : lisible, sans donnée personnelle. */
export function serializeSignupDemo(demo: SignupDemo): string {
  return [VERSION, demo.filled.join("-"), demo.plan, demo.period, demo.method].join(".");
}

/** État lu dans le cookie ; `null` sans cookie valable (pas de démonstration en cours). */
export function parseSignupDemo(raw: string | null | undefined): SignupDemo | null {
  const [version, steps, plan, period, method] = (raw ?? "").split(".");
  if (version !== VERSION || steps === undefined) return null;
  const filled = new Set(steps.split("-").filter(isGuideStepKey));
  return {
    filled: GUIDE_ORDER.filter((key) => filled.has(key)),
    plan: isPlan(plan) ? plan : SIGNUP_DEMO_START.plan,
    period: period === "annuel" ? "annuel" : "mensuel",
    method: method === "carte" ? "carte" : "prelevement",
  };
}

/** Étape remplie avec l'exemple. */
export function fillSignupDemo(demo: SignupDemo, step: GuideStepKey): SignupDemo {
  return {
    ...demo,
    filled: GUIDE_ORDER.filter((key) => key === step || demo.filled.includes(key)),
  };
}

/** Formule, rythme et moyen de paiement choisis dans la démonstration : le contrat les reprend. */
export function chooseSignupDemoPlan(
  demo: SignupDemo,
  choice: { plan: unknown; period: unknown; method: unknown },
): SignupDemo {
  return {
    ...demo,
    plan: isPlan(choice.plan) ? choice.plan : demo.plan,
    period: choice.period === "annuel" ? "annuel" : "mensuel",
    method: choice.method === "carte" ? "carte" : "prelevement",
  };
}

/** Qui peut ouvrir la démonstration : les commerciaux et l'équipe, jamais un artisan. */
export function signupDemoAllowed(role: string | null | undefined): boolean {
  return role === "commercial" || (isRole(role) && isTeam(role));
}
