// Espace insécable (U+00A0), écrite par son code pour rester visible dans le source.
const NBSP = String.fromCharCode(0xa0);

/**
 * Typographie française du site : espace insécable avant « ? ! : ; € % », à l'intérieur des
 * guillemets et entre les milliers, pour qu'aucune ligne ne commence par une ponctuation.
 */
export function frenchSpacing(text: string): string {
  return text
    .replace(/ ([?!:;»€%])/g, `${NBSP}$1`)
    .replace(/« /g, `«${NBSP}`)
    .replace(/(\d) (?=\d{3}(?!\d))/g, `$1${NBSP}`);
}

/** Grand titre : « de vos » reste sur la même ligne, la coupure tombe après un groupe de mots. */
export function keepTogether(text: string): string {
  return text.replace(/ (de|à|en) (\S+) /g, ` $1${NBSP}$2 `);
}
