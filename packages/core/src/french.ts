/**
 * Petites règles du français pour les textes composés avec un nom, une ville ou un mois
 * (F-266, ADR 0462) : élision (« d'Antibes », « d'Anthony », « qu'Inès ») et contraction des
 * articles des noms de lieux (« du Cannet », « des Adrets »).
 *
 * Autonome (aucun import) : ce fichier est aussi chargé par Deno, à travers les e-mails.
 */

// h aspiré : pas d'élision (« de Hautes-Alpes », « de Hollande »). Le h muet est la règle.
const H_ASPIRE =
  /^h(aut|ameau|ollande|ongrie|érisson|ibou|ochet|onte|arpe|asard|aie|alle|ache|êtr)/i;

/** Le mot commence par un son voyelle : « de » et « que » s'élident devant lui. */
export function startsWithVowelSound(word: string | number): boolean {
  const w = String(word).trim();
  if (!w) return false;
  const first = w.charAt(0);
  if (/[aàâäæeéèêëiîïoôöœuùûü]/i.test(first)) return true;
  // Y voyelle devant une consonne (« Yves », « Yzeure »), consonne devant une voyelle (« Yann »).
  if (/y/i.test(first)) return !/[aeiouyàâéèêîôû]/i.test(w[1] ?? "");
  if (/h/i.test(first)) return !H_ASPIRE.test(w);
  return false;
}

/** « de » devant un nom : « d'Anthony », « d'avril », « de Ludovic », « de 1 200 € ». */
export function deMot(word: string | number): string {
  return startsWithVowelSound(word) ? `d'${String(word).trim()}` : `de ${String(word).trim()}`;
}

/** « que » devant un nom : « qu'Inès », « que Ludovic ». */
export function queMot(word: string | number): string {
  return startsWithVowelSound(word) ? `qu'${String(word).trim()}` : `que ${String(word).trim()}`;
}

/** Article d'un nom de lieu (« Le Cannet », « Les Adrets »), ou null. */
function placeArticle(place: string): { article: "le" | "les"; rest: string } | null {
  const match = /^(le|les)\s+(.+)$/i.exec(place.trim());
  const article = match?.[1]?.toLowerCase();
  const rest = match?.[2];
  if ((article !== "le" && article !== "les") || !rest) return null;
  return { article, rest };
}

/** « de » devant un lieu : « d'Antibes », « de Nice », « du Cannet », « des Adrets », « de La Gaude ». */
export function deLieu(place: string): string {
  const article = placeArticle(place);
  if (article) return `${article.article === "le" ? "du" : "des"} ${article.rest}`;
  return deMot(place);
}

/** « à » devant un lieu : « à Nice », « au Cannet », « aux Adrets », « à La Gaude ». */
export function aLieu(place: string): string {
  const article = placeArticle(place);
  if (article) return `${article.article === "le" ? "au" : "aux"} ${article.rest}`;
  return `à ${place.trim()}`;
}
