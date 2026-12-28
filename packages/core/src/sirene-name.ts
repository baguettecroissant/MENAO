/**
 * Noms d'entreprises et de communes du registre Sirene, livrés en majuscules (« ALSACE ALUMINIUM
 * MIROITERIE », « SAINT-LAURENT-DU-VAR ») : affichés en casse normale pour se lire d'un coup d'œil
 * (ADR 0510). Un nom qui contient déjà des minuscules est laissé tel quel.
 */

/** Commune d'une adresse écrite en une ligne : « 14 chemin des Oliviers 06000 Nice » → « Nice ». */
export function townOfAddress(address: string): string {
  return sireneDisplayName(/(?:^|\s)\d{5}\s+(.+)$/.exec(address)?.[1] ?? address);
}

const SMALL_WORDS = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "et",
  "en",
  "sur",
  "sous",
  "aux",
  "au",
  "a",
]);
const ACRONYMS = new Set([
  "SARL",
  "SAS",
  "SASU",
  "EURL",
  "SCI",
  "SA",
  "SNC",
  "SCOP",
  "EIRL",
  "EI",
  "RGE",
  "BTP",
  "TP",
]);
const VOWELS = /[AEIOUYÀÂÄÉÈÊËÎÏÔÖÙÛÜ]/;

function capitalize(part: string): string {
  return part.charAt(0).toLocaleUpperCase("fr-FR") + part.slice(1).toLocaleLowerCase("fr-FR");
}

function formatWord(word: string, first: boolean): string {
  if (!/[A-ZÀ-Ý]/.test(word)) return word;
  const bare = word.replace(/[^A-ZÀ-Ý0-9]/g, "");
  // Sigles : formes juridiques, mots sans voyelle (SMCR), chiffres ou points (MT2R, S.M.B).
  if (ACRONYMS.has(bare) || !VOWELS.test(bare) || /[0-9.&]/.test(word)) return word;
  // Sigle entre parenthèses : « (ADH) ».
  if (/^\([A-ZÀ-Ý]{2,5}\)$/.test(word)) return word;
  return word
    .split(/([-'’])/)
    .map((part, i, parts) => {
      if (part === "-" || part === "'" || part === "’" || part === "") return part;
      const lower = part.toLocaleLowerCase("fr-FR");
      const isFirst = first && i === 0;
      // d'Azur, l'Esterel ; Saint-Laurent-du-Var.
      if (
        !isFirst &&
        parts[i + 1] &&
        /['’]/.test(parts[i + 1] ?? "") &&
        (lower === "d" || lower === "l")
      ) {
        return lower;
      }
      if (!isFirst && i > 0 && SMALL_WORDS.has(lower)) return lower;
      return capitalize(part);
    })
    .join("");
}

export function sireneDisplayName(value: string | null | undefined): string {
  if (!value) return "";
  if (/[a-zà-ÿ]/.test(value)) return value;
  return value
    .split(/(\s+)/)
    .map((word, i) => {
      if (/^\s+$/.test(word)) return word;
      const lower = word.toLocaleLowerCase("fr-FR");
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      return formatWord(word, i === 0);
    })
    .join("");
}
