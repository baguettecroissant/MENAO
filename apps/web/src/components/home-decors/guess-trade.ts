import { matchNeedPhrases } from "@menao/core";

/** Mots pris en compte : au-delà, une demande type ne se reconnaît plus. */
const WORDS = 7;
/** Pièce d'eau entière : le plombier mène le chantier, comme dans l'analyse (`analyze-need`). */
const WHOLE_BATHROOM =
  /(refaire|r[ée]nover|cr[ée]er|transformer|moderniser)\s+(enti[èe]rement\s+)?(\p{L}+\s+)?salles?\s+(de\s+bain|d.eau)/iu;

/**
 * Métier d'un besoin écrit en quelques mots, d'après les demandes types de la page de recherche
 * (ADR 0178) : rien n'est envoyé, tout se passe dans le navigateur.
 */
export function guessTrade(text: string): string | null {
  if (WHOLE_BATHROOM.test(text)) return "plombier";
  const words = text.trim().split(/\s+/);
  for (let n = Math.min(words.length, WORDS); n > 0; n--) {
    const [match] = matchNeedPhrases(words.slice(0, n).join(" "), 1);
    if (match) return match.trade;
  }
  return null;
}
