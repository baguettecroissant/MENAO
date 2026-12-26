/**
 * Contrôle des chiffres d'une réponse de « Demander à MENAO » (F-388, ADR 0557) : une surface, un
 * montant ou une durée cité dans le texte doit venir d'un calcul, du relevé ou de la question. Le
 * modèle reprend sa réponse sinon : un chiffre inventé ne part pas chez l'artisan. Sans import.
 */

/** Unités dont la valeur engage : mesures, montants, temps. */
const FIGURE =
  /(\d[\d\u00a0\u202f ]*(?:[.,]\d+)?)[\u00a0\u202f ]*(m²|m2|m³|m3|ml|mètres? (?:linéaires?|carrés?|cubes?)|€|euros?|h(?![a-zà-ÿ])|heures?|jours?|kg|litres?|plaques?|sacs?|carreaux?|cartons?)/giu;

export type Figure = { value: number; text: string };

const numberOf = (raw: string) => Number(raw.replace(/[\u00a0\u202f ]/g, "").replace(",", "."));

/** Chiffres engageants d'un texte, avec leur unité. */
export function figuresOf(text: string): Figure[] {
  return [...text.matchAll(FIGURE)].flatMap((m) => {
    const value = numberOf(m[1] ?? "");
    return Number.isFinite(value) ? [{ value, text: `${(m[1] ?? "").trim()} ${m[2]}` }] : [];
  });
}

/** Tous les nombres d'une valeur JSON ; les textes sont lus aussi (détails de calcul). */
export function numbersIn(value: unknown, found: Set<number> = new Set()): Set<number> {
  if (typeof value === "number") {
    if (Number.isFinite(value)) found.add(value);
  } else if (typeof value === "string") {
    for (const m of value.matchAll(/\d[\d\u00a0\u202f ]*(?:[.,]\d+)?/g)) {
      const n = numberOf(m[0]);
      if (Number.isFinite(n)) found.add(n);
    }
    // « 12 50 » lu en un seul nombre : chaque partie compte aussi.
    for (const m of value.matchAll(/\d+(?:[.,]\d+)?/g)) found.add(numberOf(m[0]));
  } else if (Array.isArray(value)) {
    for (const item of value) numbersIn(item, found);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) numbersIn(item, found);
  }
  return found;
}

const EURO = /€|euro/i;

/**
 * Chiffres du texte qui ne viennent de nulle part. Un arrondi passe (« environ 70 m² » pour 69,7),
 * un petit nombre entier aussi (« 2 jours », « 3 plaques » se comptent de tête).
 */
export function unsourcedFigures(answer: string, known: ReadonlySet<number>): string[] {
  const values = [...known];
  return figuresOf(answer)
    .filter(({ value, text }) => {
      if (Number.isInteger(value) && value < 10 && !EURO.test(text)) return false;
      const near = (n: number) => Math.abs(n - value) <= Math.max(0.051, Math.abs(value) * 0.011);
      // Les montants sont en centimes dans les résultats.
      return !values.some((n) => near(n) || (EURO.test(text) && near(n / 100)));
    })
    .map((f) => f.text)
    .filter((text, at, all) => all.indexOf(text) === at);
}
