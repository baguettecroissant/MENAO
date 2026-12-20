"use client";

import { usePathname } from "next/navigation";
import { stepHref, type SettingsStep } from "@/lib/artisan/settings-paths";

/**
 * Page de réglage d'un artisan validé (« Mon entreprise » ou fiche de « Ma vitrine », F-332,
 * ADR 0515), plutôt qu'étape de l'inscription : les formulaires partagés par les deux s'y
 * adaptent (« Enregistrer », liens vers les autres réglages).
 */
export function useSettingsRoute(): boolean {
  const pathname = usePathname();
  return pathname.startsWith("/pro/entreprise/") || pathname.startsWith("/pro/profil/");
}

/** Adresse d'un réglage selon la page où l'on est : « Mon entreprise » ou l'inscription. */
export function useStepHref(step: SettingsStep, suffix = "") {
  return stepHref(step, useSettingsRoute(), suffix);
}
