/** Mots de liaison et formes juridiques : ils ne comptent pas dans les initiales. */
const SKIPPED =
  /^(a|à|au|aux|d|de|des|du|en|et|l|la|le|les|sur|sarl|sas|sasu|eurl|ei|eirl|sa|sci|scop)$/i;

/**
 * Initiales d'une entreprise ou d'une personne, pour sa plaque ou sa pastille (F-441) :
 * « Franchi & Fils » → FF, « Plomberie des Oliviers » → PO, « Les Façades » → LF.
 */
export function companyInitials(name: string, count = 2): string {
  const words = name
    .normalize("NFC")
    .split(/[\s'’]+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word));
  const kept = words.filter((word) => !SKIPPED.test(word));
  return (kept.length > 1 ? kept : words)
    .slice(0, count)
    .map((word) => (word[0] ?? "").toUpperCase())
    .join("");
}
