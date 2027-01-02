/**
 * Logiciel seul (F-515, ADR 0674) : les outils de MENAO sans les demandes de chantier, pour un
 * artisan hors des départements ouverts, ou qui a déjà assez de travail.
 */

import { departementOfInsee } from "./zone-territories";

/** Départements où MENAO envoie des demandes de chantier aux artisans qui s'inscrivent. */
export const OPEN_DEPARTEMENTS: readonly string[] = ["06"];

export const SOFTWARE_PATH = "/logiciel";
export const SOFTWARE_SIGNUP_PATH = "/logiciel/inscription";
/** Compte créé : ouvre l'espace (ou dit ce qui l'empêche), puis propose par quoi commencer. */
export const SOFTWARE_OPENING_PATH = "/logiciel/ouverture";
/** Durée de l'essai, comme `open_software_space` dans la base. */
export const SOFTWARE_TRIAL_DAYS = 30;
/** Métiers choisis pendant l'inscription courte, comme la base à la création du compte. */
export const SOFTWARE_SIGNUP_MAX_TRADES = 2;

/** Les demandes de chantier sont-elles ouvertes dans cette commune (code INSEE) ? */
export function jobsOpenIn(codeInsee: string): boolean {
  const departement = departementOfInsee(codeInsee);
  return departement !== null && OPEN_DEPARTEMENTS.includes(departement);
}

export type SoftwareOptionCode = "manon" | "etudes";

export type SoftwareOption = {
  code: string;
  name: string;
  detail: string;
  priceCents: number;
  chosen: boolean;
  /** Minutes de Manon au téléphone pendant l'essai ; null : sans objet. */
  trialMinutes: number | null;
};

export type SoftwareAccess = {
  trialEndsAt: string;
  active: boolean;
  priceCents: number;
  /** Il a demandé à recevoir des chantiers : son dossier est à finir. */
  jobsRequested: boolean;
  /** Les demandes sont ouvertes dans la commune de son siège. */
  jobsOpen: boolean;
  options: SoftwareOption[];
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Réponse de `my_software()` ; null pour un artisan qui n'a pas que le logiciel. */
export function parseSoftware(value: unknown): SoftwareAccess | null {
  if (!isObj(value) || typeof value.fin_essai !== "string") return null;
  return {
    trialEndsAt: value.fin_essai,
    active: value.actif === true,
    priceCents: typeof value.prix_centimes === "number" ? value.prix_centimes : 0,
    jobsRequested: typeof value.chantiers_demandes_le === "string",
    jobsOpen: typeof value.code_insee === "string" && jobsOpenIn(value.code_insee),
    options: (Array.isArray(value.options) ? value.options : []).filter(isObj).map((option) => ({
      code: String(option.code ?? ""),
      name: String(option.nom ?? ""),
      detail: String(option.detail ?? ""),
      priceCents: typeof option.prix_centimes === "number" ? option.prix_centimes : 0,
      chosen: option.choisie === true,
      trialMinutes: typeof option.minutes_essai === "number" ? option.minutes_essai : null,
    })),
  };
}

/** Ce que coûtera le mois après l'essai : la formule et les options choisies, hors taxes. */
export function softwareMonthlyCents(
  access: Pick<SoftwareAccess, "priceCents" | "options">,
): number {
  return access.options.reduce(
    (total, option) => total + (option.chosen ? option.priceCents : 0),
    access.priceCents,
  );
}

/** Jours d'essai restants, le jour entamé compris ; 0 une fois l'essai terminé. */
export function softwareTrialDaysLeft(trialEndsAt: string, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(trialEndsAt) - now.getTime()) / 86_400_000));
}
