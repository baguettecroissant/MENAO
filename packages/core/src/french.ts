/**
 * Petites règles du français pour les textes composés avec un nom, une ville ou un mois
 * (F-266, ADR 0462) : élision (« d'Antibes », « d'Anthony », « qu'Inès ») et contraction des
 * articles des noms de lieux (« du Cannet », « des Adrets »), premier du mois et espaces insécables.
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

const FIRST_DAY = /(^|\D)1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/g;

/** « 1 janvier » → « 1er janvier » : `Intl` n'écrit pas l'ordinal (ADR 0454). */
export function firstOfMonth(text: string): string {
  return text.replace(FIRST_DAY, (_match, before: string) => `${before}1er `);
}

// Espace insécable (U+00A0), écrite par son code pour rester visible dans le source.
const NBSP = String.fromCharCode(0xa0);
const SPACED = /[?!:;»«€%]|\d (?:\d|h\b)/;

/**
 * Typographie française : espace insécable avant « ? ! : ; € % », à l'intérieur des guillemets et
 * entre les milliers, et dans « 7 h 30 », pour qu'aucune ligne ne commence par une ponctuation.
 */
export function frenchSpacing(text: string): string {
  if (!SPACED.test(text)) return text;
  return text
    .replace(/ ([?!:;»€%])/g, `${NBSP}$1`)
    .replace(/« /g, `«${NBSP}`)
    .replace(/(\d) (?=\d{3}(?!\d))/g, `$1${NBSP}`)
    .replace(
      /(\d) h(?: (?=\d\d(?!\d))|\b)/g,
      (m, d: string) => `${d}${NBSP}h${m.endsWith(" ") ? NBSP : ""}`,
    );
}

const CITY_LINKS = /^(à|au|aux|d|de|des|du|en|et|l|la|le|les|lès|sous|sur)$/;

/**
 * Commune du registre des entreprises, écrite en capitales (« CAGNES-SUR-MER ») : en casse
 * ordinaire, « Cagnes-sur-Mer ». Un nom déjà en minuscules est rendu tel quel.
 */
export function cityName(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name
    .toLowerCase()
    .split(/([\s'’-]+)/)
    .map((part, i) =>
      i > 0 && CITY_LINKS.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join("");
}
