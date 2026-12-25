/** Mots qui restent en minuscules au milieu d'un nom : « Marc de La Tour ». */
const PARTICLES = new Set(["de", "du", "des", "et"]);

const capitalize = (word: string) =>
  word.replace(/(^|[-'’])(\p{Ll})/gu, (match, before: string, letter: string, at: number) =>
    // « d'Amico » : la particule garde sa minuscule.
    at === 0 && /^d['’]/.test(word) ? match : `${before}${letter.toUpperCase()}`,
  );

/**
 * Prénom et nom tapés d'une traite dans une recherche (« marie dupont ») : de quoi remplir la fiche
 * d'un nouveau client sans rien retaper (F-377). Un seul mot est un nom ; avec plusieurs, le premier
 * est le prénom. Tout en minuscules, les mots prennent leur majuscule ; sinon la saisie est gardée.
 */
export function splitPersonName(text: string): { firstName: string; lastName: string } {
  const typed = text.trim().split(/\s+/).filter(Boolean);
  const plain = typed.every((word) => word === word.toLowerCase());
  const words = plain
    ? typed.map((word) => (PARTICLES.has(word) ? word : capitalize(word)))
    : typed;
  const [first = "", ...rest] = words;
  return rest.length === 0
    ? { firstName: "", lastName: first }
    : { firstName: first, lastName: rest.join(" ") };
}

/**
 * Ce qui est tapé dans la recherche d'un client commence la fiche du nouveau (F-377) : un nom, une
 * entreprise, un téléphone ou un e-mail. Un SIREN reste à la recherche au registre.
 */
export function clientFromSearch(text: string, kind: "particulier" | "pro") {
  const typed = text.trim();
  const empty = { firstName: "", lastName: "", companyName: "", phone: "", email: "" };
  if (/^\S+@\S+$/.test(typed)) return { ...empty, email: typed };
  if (/^[\d\s.+()-]+$/.test(typed)) {
    const digits = typed.replace(/\D/g, "").length;
    const siren = kind === "pro" && (digits === 9 || digits === 14);
    return siren ? empty : { ...empty, phone: typed };
  }
  return kind === "pro"
    ? { ...empty, companyName: typed }
    : { ...empty, ...splitPersonName(typed) };
}
