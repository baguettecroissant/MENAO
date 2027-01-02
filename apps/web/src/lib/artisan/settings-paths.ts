import type { AnyRoute } from "@/lib/route";

/**
 * Grand rangement (lot 5, F-332, ADR 0515) : une fois l'artisan validé, chaque réglage de son
 * entreprise a sa page dans « Mon entreprise » (la fiche dans « Ma vitrine ») ; les pages de
 * l'inscription (/pro/onboarding/*) ne servent plus qu'aux nouveaux artisans.
 */

/**
 * Artisan dont l'inscription est terminée : validé, suspendu, ou radié (qui garde l'accès à son
 * espace, comme le suspendu). Ses réglages se font depuis « Mon entreprise ».
 */
export function inCompanySettings(status: string | null | undefined): boolean {
  return status === "valide" || status === "suspendu" || status === "radie";
}

export type SettingsStep =
  | "entreprise"
  | "logo"
  | "metiers"
  | "zone"
  | "paiements"
  | "documents"
  | "charte"
  | "formule"
  | "profil";

/** Page de chaque réglage pour un artisan validé. */
export const SETTINGS_PATHS = {
  entreprise: "/pro/entreprise/identite",
  logo: "/pro/entreprise/logo",
  metiers: "/pro/entreprise/metiers",
  zone: "/pro/entreprise/zone",
  paiements: "/pro/entreprise/paiements",
  documents: "/pro/entreprise/documents",
  charte: "/pro/entreprise/charte",
  formule: "/pro/entreprise/formule",
  profil: "/pro/profil/modifier",
} as const satisfies Record<SettingsStep, string>;

/** Même réglage pendant l'inscription : son étape. */
const ONBOARDING_PATHS: Record<SettingsStep, string> = {
  entreprise: "/pro/onboarding/entreprise",
  logo: "/pro/onboarding/profil",
  metiers: "/pro/onboarding/metiers",
  zone: "/pro/onboarding/zone",
  paiements: "/pro/onboarding/paiements",
  documents: "/pro/onboarding/documents",
  charte: "/pro/onboarding/charte",
  formule: "/pro/onboarding/formule",
  profil: "/pro/onboarding/profil",
};

/** Adresse d'un réglage pour un artisan validé, avec une suite (`/stripe`, `?type=kbis`, `#…`). */
export function settingsHref(step: SettingsStep, suffix = ""): AnyRoute {
  return `${SETTINGS_PATHS[step]}${suffix}` as AnyRoute;
}

/**
 * Adresse d'un réglage : sa page dans « Mon entreprise » pour un artisan validé (`settings`),
 * son étape pendant l'inscription.
 */
export function stepHref(step: SettingsStep, settings: boolean, suffix = ""): AnyRoute {
  if (settings) return settingsHref(step, suffix);
  // Pendant l'inscription, le logo se dépose avec l'image de la fiche.
  if (step === "logo") return `${ONBOARDING_PATHS.logo}#logo` as AnyRoute;
  return `${ONBOARDING_PATHS[step]}${suffix}` as AnyRoute;
}

/** Adresse d'un réglage d'après le statut de l'artisan. */
export function stepHrefFor(
  step: SettingsStep,
  status: string | null | undefined,
  suffix = "",
): AnyRoute {
  return stepHref(step, inCompanySettings(status), suffix);
}

/** Retour à « Mon entreprise » après un réglage enregistré, avec son message de confirmation. */
export function companySavedHref(saved: SavedSetting): AnyRoute {
  return `/pro/entreprise?enregistre=${saved}` as AnyRoute;
}

/** Réglages qui ramènent à « Mon entreprise » une fois enregistrés. */
export const SAVED_SETTINGS = ["entreprise", "metiers", "zone"] as const;
export type SavedSetting = (typeof SAVED_SETTINGS)[number];

export function isSavedSetting(value: unknown): value is SavedSetting {
  return typeof value === "string" && (SAVED_SETTINGS as readonly string[]).includes(value);
}
