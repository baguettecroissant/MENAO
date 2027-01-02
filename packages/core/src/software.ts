/**
 * Logiciel seul (F-515, ADR 0674) : les outils de MENAO sans les demandes de chantier, pour un
 * artisan hors des départements ouverts, ou qui a déjà assez de travail.
 */

import { departementOfInsee } from "./zone-territories";

/** Départements où MENAO envoie des demandes de chantier aux artisans qui s'inscrivent. */
export const OPEN_DEPARTEMENTS: readonly string[] = ["06"];

export const SOFTWARE_PATH = "/logiciel";
export const SOFTWARE_SIGNUP_PATH = "/logiciel/inscription";
/** Compte créé : le paiement ouvre l'espace, puis la page propose par quoi commencer. */
export const SOFTWARE_OPENING_PATH = "/logiciel/ouverture";
/** Formulaire de la carte, ouvert par un chargement complet de la page. */
export const SOFTWARE_CHECKOUT_PATH = "/logiciel/reglement";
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
  /** Arrêtée, mais payée jusqu'à cette date ; null sinon. */
  openUntil: string | null;
};

/** Le prix du logiciel et de ses options, avant de payer. */
export type SoftwareOffer = { priceCents: number; options: SoftwareOption[] };

export type SoftwareAccess = {
  /** Abonnement en cours ; un paiement refusé garde l'accès 15 jours. */
  active: boolean;
  /** Dernier paiement refusé : la carte est à changer. */
  unpaid: boolean;
  /** Prochain prélèvement, ou dernier jour si l'abonnement est arrêté. */
  periodEnd: string | null;
  stopping: boolean;
  priceCents: number;
  /** Il a demandé à recevoir des chantiers : son dossier est à finir. */
  jobsRequested: boolean;
  /** Les demandes sont ouvertes dans la commune de son siège. */
  jobsOpen: boolean;
  options: SoftwareOption[];
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const parseOptions = (value: unknown): SoftwareOption[] =>
  (Array.isArray(value) ? value : []).filter(isObj).map((option) => ({
    code: String(option.code ?? ""),
    name: String(option.nom ?? ""),
    detail: String(option.detail ?? ""),
    priceCents: typeof option.prix_centimes === "number" ? option.prix_centimes : 0,
    chosen: option.choisie === true,
    openUntil: typeof option.jusqua === "string" ? option.jusqua : null,
  }));

/** Réponse de `software_offer()` ; null si l'offre n'est pas lisible. */
export function parseSoftwareOffer(value: unknown): SoftwareOffer | null {
  if (!isObj(value) || typeof value.prix_centimes !== "number") return null;
  return { priceCents: value.prix_centimes, options: parseOptions(value.options) };
}

/** Réponse de `my_software()` ; null pour un artisan qui n'a pas que le logiciel. */
export function parseSoftware(value: unknown): SoftwareAccess | null {
  if (!isObj(value) || typeof value.prix_centimes !== "number") return null;
  return {
    active: value.actif === true,
    unpaid: value.impaye === true,
    periodEnd: typeof value.fin_periode === "string" ? value.fin_periode : null,
    stopping: value.arret === true,
    priceCents: value.prix_centimes,
    jobsRequested: typeof value.chantiers_demandes_le === "string",
    jobsOpen: typeof value.code_insee === "string" && jobsOpenIn(value.code_insee),
    options: parseOptions(value.options),
  };
}

/** Le mois, hors taxes : la formule et les options choisies. */
export function softwareMonthlyCents(
  offer: Pick<SoftwareOffer, "priceCents"> & {
    options: readonly Pick<SoftwareOption, "chosen" | "priceCents">[];
  },
): number {
  return offer.options.reduce(
    (total, option) => total + (option.chosen ? option.priceCents : 0),
    offer.priceCents,
  );
}
