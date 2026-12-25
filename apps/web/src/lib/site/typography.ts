export { frenchSpacing } from "@menao/core";

// Espace insécable (U+00A0), écrite par son code pour rester visible dans le source.
const NBSP = String.fromCharCode(0xa0);

/** « rendez-vous », « e-mail » : le trait d'union ne se coupe pas en fin de ligne. */
export function solidHyphens(text: string): string {
  return text.replace(/(\p{L})-(?=\p{L})/gu, `$1${String.fromCharCode(0x2011)}`);
}

/** Grand titre : « de vos », « du BTP » restent sur la même ligne, la coupure tombe après un groupe de mots. */
export function keepTogether(text: string): string {
  return text.replace(/ (de|du|à|en) (\S+) /g, ` $1${NBSP}$2 `);
}
