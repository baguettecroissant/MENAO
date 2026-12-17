/**
 * Lot 118, facture électronique lot A (F-311, ADR 0502) : TVA de l'artisan et nature de
 * l'opération. Règles pures, partagées par la base (miroir en SQL), le site, l'appli et les PDF.
 * TODO(legal) : classement des travaux avec fournitures en « prestation de services », mention
 * « EI » et option sur les débits, à faire confirmer par l'expert-comptable.
 */

export const VAT_REGIMES = ["franchise", "reel_simplifie", "reel_normal"] as const;
export type VatRegime = (typeof VAT_REGIMES)[number];

export function isVatRegime(value: unknown): value is VatRegime {
  return typeof value === "string" && (VAT_REGIMES as readonly string[]).includes(value);
}

/**
 * Régime proposé avant la réponse de l'artisan : la franchise s'il ne facture pas la TVA, sinon
 * le réel simplifié (le plus courant pour un artisan). L'artisan confirme toujours.
 */
export function suggestedVatRegime(assujettiTva: boolean | null): VatRegime {
  return assujettiTva === false ? "franchise" : "reel_simplifie";
}

/** La question « Ma TVA » reste à poser : régime jamais confirmé. */
export function vatSettingsPending(regime: string | null | undefined): boolean {
  return !isVatRegime(regime);
}

export const OPERATION_CATEGORIES = ["services", "biens"] as const;
export type OperationCategory = (typeof OPERATION_CATEGORIES)[number];

/**
 * Nature de l'opération d'après les types de lignes (même règle que app.operation_category) :
 * des fournitures seules sont une livraison de biens ; dès qu'il y a de la main-d'œuvre ou une
 * autre ligne (fourniture et pose), une prestation de services. Jamais « mixte ».
 */
export function operationCategory(
  lineTypes: readonly (string | null | undefined)[],
): OperationCategory {
  return lineTypes.length > 0 && lineTypes.every((t) => t === "materiel") ? "biens" : "services";
}

/** Catégorie juridique INSEE d'un entrepreneur individuel (micro-entrepreneur compris). */
const INDIVIDUAL = "1000";

/** Entrepreneur individuel (micro-entrepreneur compris) : pas de capital social, « EI » au nom. */
export function isIndividualEntrepreneur(legalFormCode: string | null | undefined): boolean {
  return legalFormCode === INDIVIDUAL;
}

/**
 * Nom de l'entreprise sur ses documents : « EI » ajouté au nom d'un entrepreneur individuel
 * (article L526-22 du code de commerce), sauf s'il y figure déjà.
 */
export function issuerDisplayName(name: string, legalFormCode: string | null | undefined): string {
  const trimmed = name.trim();
  if (!isIndividualEntrepreneur(legalFormCode) || !trimmed) return trimmed;
  return /(^|\s)E\.?I\.?(\s|$)|entrepreneur individuel/i.test(trimmed) ? trimmed : `${trimmed} EI`;
}
