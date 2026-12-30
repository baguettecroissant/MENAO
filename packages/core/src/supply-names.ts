/**
 * Le même article sous deux noms (F-486) : « Receveur extra-plat en résine 120 × 90 cm » dans la
 * bibliothèque, « RECEVEUR EXTRA PLAT RESINE 120X90 » sur la facture. Prudent : les dimensions
 * doivent être les mêmes, le premier mot aussi, et rien ne doit se contredire (blanc, noir).
 */

const SMALL = new Set(
  "a au aux avec d de des du en et l la le les ou par pour sans sur un une cm mm m ml l kg w v".split(
    " ",
  ),
);
const NUMBERS: Record<string, string> = { deux: "2", trois: "3", quatre: "4", cinq: "5", six: "6" };
const UNITS = new Set(["cm", "mm", "m", "ml", "l", "kg", "w", "v"]);
/** Deux mots d'une même ligne se contredisent. */
const AGAINST: Record<string, number> = {};
[
  "blanc noir gris beige taupe anthracite inox chrome laiton dore cuivre pvc multicouche per acier",
  "male femelle",
  "droit coude equerre te",
  "gauche droite",
  "chaud froid",
  "simple double triple",
  "interieur exterieur",
  "vertical horizontal",
  "mural sol",
].forEach((line, family) => line.split(" ").forEach((word) => (AGAINST[word] = family)));

type SupplyName = {
  head: string;
  words: Set<string>;
  /** Nombres du nom, dans l'ordre alphabétique : « 120|90 ». */
  numbers: string;
  units: Set<string>;
};

export function supplyName(text: string): SupplyName {
  const units = new Set<string>();
  const numbers = new Set<string>();
  const words: string[] = [];
  const tokens = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1.$2")
    // « 120x90 », « 120 × 90 » : deux nombres.
    .replace(/(\d)\s*[x×*]\s*(?=\d)/g, "$1 ")
    // « 200l », « 40mm » : le nombre et son unité.
    .replace(/(\d)(cm|mm|ml|m|l|kg|w|v)\b/g, "$1 $2")
    .replace(/[^a-z0-9./]+/g, " ")
    .split(" ")
    .map((t) => t.replace(/^[./]+|[./]+$/g, ""))
    .filter(Boolean);
  tokens.forEach((token, i) => {
    const t = NUMBERS[token] ?? token;
    if (/\d/.test(t)) {
      numbers.add(t);
      return;
    }
    if (UNITS.has(t) && /\d/.test(tokens[i - 1] ?? "")) units.add(t);
    if (!SMALL.has(t) && t.length > 1) words.push(t.length > 3 ? t.replace(/[sx]$/, "") : t);
  });
  return {
    head: words[0] ?? "",
    words: new Set(words),
    numbers: [...numbers].sort().join("|"),
    units,
  };
}

/** « recev » abrège « receveur ». */
const sameWord = (a: string, b: string) =>
  a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

/** Même article ? Entre 0 (non) et 1 (mêmes mots). */
export function supplyLikeness(a: SupplyName, b: SupplyName): number {
  if (!a.head || !sameWord(a.head, b.head) || a.numbers !== b.numbers) return 0;
  if (a.units.size > 0 && b.units.size > 0 && ![...a.units].some((u) => b.units.has(u))) return 0;
  const [wa, wb] = [[...a.words], [...b.words]];
  const onlyA = wa.filter((w) => !wb.some((x) => sameWord(w, x)));
  const onlyB = wb.filter((w) => !wa.some((x) => sameWord(w, x)));
  const against = onlyA.some((w) =>
    onlyB.some((x) => AGAINST[w] !== undefined && AGAINST[w] === AGAINST[x]),
  );
  if (against) return 0;
  const shared = Math.min(wa.length - onlyA.length, wb.length - onlyB.length);
  // Un seul mot en commun ne dit rien, sauf avec des dimensions : « Tube 16 × 1 » n'est pas « Tube 16 × 1,5 ».
  if (shared < (a.numbers ? 1 : 2) + 1 && !(shared === wa.length && shared === wb.length)) return 0;
  const small = shared / Math.min(wa.length, wb.length);
  const large = shared / Math.max(wa.length, wb.length);
  return small >= 0.75 && large >= 0.5 ? large : 0;
}
