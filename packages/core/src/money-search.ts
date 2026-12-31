/**
 * Recherche dans les listes d'Argent (F-491) : devis et factures, par client, numéro, chantier ou
 * montant, sans accents ni majuscules.
 */

/** En dessous, la liste se lit d'un coup d'œil : pas de recherche. */
export const MONEY_SEARCH_MIN = 5;

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** « 1 250,50 € » s'écrit aussi « 1250.50 » : milliers recollés, virgule, sans symbole. */
const plainAmounts = (query: string) =>
  query
    .replace(/€/g, " ")
    .replace(/(\d)\s+(?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d)\.(?=\d)/g, "$1,");

/**
 * La ligne répond-elle à la recherche ? Tous les mots doivent s'y trouver ; un nombre peut être le
 * début du montant (« 1250 » trouve 1 250,50 €).
 */
export function matchesMoneyQuery(
  row: { texts: readonly (string | null | undefined)[]; amountsCents?: readonly number[] },
  query: string,
): boolean {
  const haystack = fold(row.texts.filter(Boolean).join(" "));
  const amounts = (row.amountsCents ?? []).map((cents) => {
    const whole = Math.abs(cents);
    return `${Math.floor(whole / 100)},${String(whole % 100).padStart(2, "0")}`;
  });
  const found = (text: string) =>
    text
      .split(/\s+/)
      .filter(Boolean)
      .every(
        (word) => haystack.includes(word) || amounts.some((amount) => amount.startsWith(word)),
      );
  const words = fold(query);
  return found(words) || found(plainAmounts(words));
}
