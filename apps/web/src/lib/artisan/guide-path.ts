import { ONBOARDING_STEPS, isGuideStepKey, type GuideStepKey } from "@menao/core";

/** Étape du parcours guidé affichée à l'écran, d'après l'adresse ; null hors d'une étape. */
export function guideKeyFromPath(pathname: string, type: string | null): GuideStepKey | null {
  // Les trois attestations sur un seul écran (ADR 0376) : une étape du parcours sans étape du
  // dossier à elle (elles font partie des documents).
  if (pathname.startsWith("/pro/onboarding/attestations")) return "attestations";
  const step = ONBOARDING_STEPS.find((s) => pathname.startsWith(`/pro/onboarding/${s.key}`))?.key;
  const key = step === "documents" ? type : step;
  return isGuideStepKey(key) ? key : null;
}
