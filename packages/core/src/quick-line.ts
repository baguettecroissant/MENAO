/**
 * Ligne de devis tapée d'un trait (F-377) : « 3 prises Legrand à 22,50 € » devient une quantité, une
 * désignation et un prix, sur place, sans IA ni réseau.
 *
 * Un montant faux coûte plus cher qu'une ligne pas comprise. Chaque nombre du texte doit donc
 * s'expliquer : quantité, dimension (« 60x60 », « 14 mm ») ou numéro (« RAL 9010 »). S'il en reste
 * un, ou si deux peuvent être la quantité, elle n'est pas devinée : le prix va dans son champ et
 * l'artisan donne la quantité (`complete` faux). Un prix qui se lit de deux façons ne se lit pas.
 */
import {
  QUOTE_LIMITS,
  type QuoteLineType,
  type QuoteUnit,
  parseEuros,
  parseQuantity,
} from "./quote";
import { normalizeDesignation } from "./quote-draft";

// ---------------------------------------------------------------------------
// Type de la ligne d'après sa désignation
// ---------------------------------------------------------------------------

/** Premiers mots d'un travail. Les mots à double sens (« remplacement ») restent des fournitures. */
const LABOR_WORDS = new Set([
  "pose",
  "depose",
  "repose",
  "installation",
  "montage",
  "demontage",
  "remontage",
  "raccordement",
  "branchement",
  "percement",
  "percage",
  "saignee",
  "saignees",
  "demolition",
  "decapage",
  "poncage",
  "nettoyage",
  "reglage",
  "depannage",
  "intervention",
  "recherche",
  "diagnostic",
  "debouchage",
  "ramonage",
  "preparation",
  "protection",
  "terrassement",
  "coulage",
]);
const OTHER_WORDS = new Set([
  "deplacement",
  "deplacements",
  "evacuation",
  "livraison",
  "location",
  "benne",
  "frais",
  "forfait",
  "etude",
  "echafaudage",
  "nacelle",
]);

/** « Pose du carrelage » → main d'œuvre, « Déplacement » → autre, sinon fourniture ; null si vide. */
export function guessLineType(designation: string): QuoteLineType | null {
  const words = normalizeDesignation(designation).split(" ").filter(Boolean);
  const first = words[0];
  if (!first) return null;
  // « œ » disparaît des mots comparés : « main d'œuvre » se lit « main d uvre ».
  if (LABOR_WORDS.has(first) || (first === "main" && words[1] === "d")) return "main_oeuvre";
  if (first === "mise" && (words[2] === "service" || words[2] === "place")) return "main_oeuvre";
  return OTHER_WORDS.has(first) ? "autre" : "materiel";
}

// ---------------------------------------------------------------------------
// Mots de la phrase
// ---------------------------------------------------------------------------

export type QuickLine = {
  designation: string;
  /** Null : le texte ne donne pas la quantité, ou elle peut se lire de deux façons. */
  quantityMilli: number | null;
  unit: QuoteUnit;
  /** Vrai : l'unité vient du texte ; faux : proposée d'après le type. */
  unitSaid: boolean;
  /** Prix unitaire HT ; null : quantité comprise, prix à donner. */
  unitPriceHtCents: number | null;
  type: QuoteLineType;
  /** Vrai : quantité et prix lus sans doute possible, la ligne peut entrer au devis d'un trait. */
  complete: boolean;
};

const PLAIN = "\\d+(?:[.,]\\d{1,3})?";
const GROUPED = "\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,3})?";
const NUMBER = `(?:${GROUPED}|${PLAIN})`;
const M = "m(?:è|e)tres?";

type UnitWords = readonly (readonly [QuoteUnit, string])[];
/** Unités qui disent une quantité, du mot le plus long au plus court. */
const FIRM_UNITS: UnitWords = [
  ["m2", `${M}\\s+carr(?:é|e)s?|m²|m2`],
  ["m3", `${M}\\s+cubes?|m³|m3`],
  ["ml", `${M}\\s+lin(?:é|e)aires?|ml`],
  ["h", "heures?|h"],
  ["jour", "journ(?:é|e)es?|jours?|j"],
  ["forfait", "forfaits?"],
  ["u", "unit(?:é|e)s?|pcs?|u"],
];
/** « 100 m » est une longueur ou une couronne ; « 200 l » et « 25 kg », souvent une contenance. */
const LOOSE_UNITS: UnitWords = [
  ["m", `${M}|m`],
  ["kg", "kilogrammes?|kilos?|kg"],
  ["l", "litres?|l"],
];
const UNIT_WORDS: UnitWords = [...FIRM_UNITS, ...LOOSE_UNITS];
const either = (units: UnitWords) => `(?:${units.map(([, words]) => words).join("|")})`;
const FIRM = either(FIRM_UNITS);
const LOOSE = either(LOOSE_UNITS);
const ANY_UNIT = either(UNIT_WORDS);

/** Dimensions, puissances, durées, rangs : le nombre qui les précède n'est pas une quantité. */
const SIZE =
  "(?:mm²|mm2|mm|cm²|cm2|cm|dm|km|kwh|kw|w|kva|va|v|ma|ah|a|bars?|kpa|pa|btu|db|hz|k|pouces?|ans?|" +
  'mois|min(?:utes?)?|er|(?:i?è|e|i?e)me|nde?|e|%|°c?|"|m3/h|m³/h|l/min|l/h)';
/** Mots suivis d'un numéro : « RAL 9010 », « Ø 16 », « en 2 couches », « chambre 2 ». */
const LABEL =
  "(?:ral|ncs|r(?:é|e)f(?:(?:é|e)rences?)?|n°|no|num(?:é|e)ro|type|s(?:é|e)rie|classe|norme|nf|en|" +
  "dtu|dn|pn|ip|ik|ba|r|cat(?:(?:é|e)gorie)?|(?:é|e)p(?:aisseur)?|ø|diam(?:(?:è|e)tre)?|taille|" +
  "mod(?:è|e)le|gamme|lot|zone|phase|tranche|(?:é|e)tage|niveau|b(?:â|a)timent|chambre|salle|" +
  "pi(?:è|e)ce|appartement|appt)";
const LABEL_ONLY = new RegExp(`^${LABEL}$`, "i");
/** Petits mots qui suivent un nombre sans être ce qu'il compte. */
const SMALL_WORDS = "(?:x|en|et|ou|à|a|de|du|des|sur|par|pour|le|la|les|soit)";
/** Ce qui décrit le travail sans se vendre à l'unité : « 2 couches de peinture ». */
const DESCRIPTIVE = "(?:couches?|passes?|faces?|c(?:ô|o)t(?:é|e)s?)";
/** Une ligne n'est jamais négative : une remise ne se lit pas (« remise en service », si). */
const DEDUCTION =
  /^(?:[-−]\s*\d|(?:moins|rabais|r(?:é|e)duction|ristourne|avoir|acompte|d(?:é|e)duction|remise(?!\s+(?:en|à|a|au|aux)\s))(?!\p{L}))/iu;
/**
 * Vendu entier, avec sa contenance : « Benne 8 m³ », « Palette 50 m² », « Rouleau 100 m ». Le prix
 * est celui du tout, comme pour « Forfait pose 25 m² ».
 */
const WHOLE_WORDS =
  "(?:bennes?|cuves?|citernes?|fosses?|palettes?|rouleaux?|couronnes?|bobines?|tourets?|" +
  "bo(?:î|i)tes?|cartons?|paquets?|packs?|kits?|lots?(?=\\s+de)|sacs?|seaux?|bidons?|pots?|" +
  "big[\\s-]?bags?)(?=\\s|$)";
const WHOLE = new RegExp(`(?:^|\\s)(?:forfait(?=\\s|$)|${WHOLE_WORDS})`, "i");
/** Cartouches et bidons : « Silicone 300 ml » n'a pas 300 mètres linéaires. */
const LIQUID =
  /silicone|mastic|colle|cartouche|a(?:é|e)rosol|bombe|mousse|r(?:é|e)sine|spray|graisse|nettoyant|produit|gel|vernis|lasure|primaire|peinture|flacon|bidon/i;

const COUNT_WORDS = [
  "un|une",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
];

function unitFrom(word: string | undefined): QuoteUnit | null {
  if (!word) return null;
  if (/^(?:pi(?:è|e)ces?|chacune?)$/i.test(word)) return "u";
  return UNIT_WORDS.find(([, words]) => new RegExp(`^(?:${words})$`, "i").test(word))?.[0] ?? null;
}

const sameUnit = (a: QuoteUnit, b: QuoteUnit) => a === b || (/^ml?$/.test(a) && /^ml?$/.test(b));

const numberOf = (text: string) => Number(text.replace(",", "."));

// ---------------------------------------------------------------------------
// Le prix, à la fin
// ---------------------------------------------------------------------------

const PRICE = new RegExp(
  `(${NUMBER})\\s*(?:€|euros?|eur)(?:\\s*(?:ht|hors\\s+taxes?))?` +
    `(?:\\s*(?:/|par|le|la|l['’]|de\\s+l['’]|du|de\\s+la)?\\s*(${ANY_UNIT}|pi(?:è|e)ces?|chacune?))?\\s*$`,
  "i",
);
/** Sans « € », seul un « à » annonce un prix. */
const BARE_PRICE = new RegExp(`(?:^|\\s)(?:à|a|@)\\s*(${NUMBER})\\s*$`, "i");
/**
 * « 22 euros 50 », « 129€90 » : l'écriture de la dictée du téléphone, quand les centimes finissent
 * le prix. « 28 € 32 m² » n'a pas de centimes.
 */
const SPOKEN_CENTS = new RegExp(
  "(^|[^\\d.,])(\\d+(?: \\d{3})*)\\s*(?:€|euros?)\\s*(\\d{2})(?:\\s*centimes?)?" +
    "(?=\\s*(?:$|ht(?:[\\s/]|$)|hors\\s|/|par\\s|le\\s|la\\s|l['’]|du\\s|de\\s+l|pi(?:è|e)ce(?:\\s|$)|chacun))",
  "gi",
);

/** Ce qui relie le prix au texte : « à », rien, « x » (quantité × prix) ou « pour » (un total). */
type Link = "at" | "none" | "times" | "total";

/** Texte devant le prix, sans le mot qui les relie ; null quand le prix ne se lit pas sûrement. */
function readLink(before: string): { head: string; link: Link } | null {
  const text = before.trimEnd();
  const glued = text.length === before.length;
  const without = (pattern: RegExp, link: Link) => ({
    head: text.replace(pattern, "").trimEnd(),
    link,
  });
  // « Remise -50 € » : un signe moins ; « Prise - 22 € » : un tiret.
  if (/[-−–—]$/.test(text)) return glued ? null : without(/[-−–—]$/, "at");
  if (/[:@]$/.test(text)) return without(/[:@]$/, "at");
  if (/(?:^|\s)à$/i.test(text)) return without(/à$/i, "at");
  if (/(?:^|\s)a$/i.test(text)) {
    // « 20 A 25 € » : des ampères. « 3 a 25 € » : un accent oublié, ou des ampères ?
    if (/\d\s+a$/.test(text)) return null;
    if (!/\d\s+A$/.test(text)) return without(/a$/i, "at");
  }
  if (/(?:^|[\s\d²³])[x×*]$/i.test(text)) return without(/[x×*]$/i, "times");
  if (/=$/.test(text)) return without(/=$/, "total");
  const total = /(?:^|\s)(?:pour|soit|total|au\s+total|en\s+tout)$/i;
  if (total.test(text)) return without(total, "total");
  const of = /(?:^|\s)(?:de|d['’]|du)$/i;
  if (of.test(text)) return without(of, "at");
  // Collé à autre chose qu'une espace (« Ø16 € »), le nombre n'est pas un prix.
  return glued && text !== "" ? null : { head: text, link: "none" };
}

/**
 * « Dépose baignoire 1 200 € » : 1 200 €, ou un numéro puis 200 € ? Les milliers ne se lisent
 * derrière un texte que si le mot d'avant n'attend pas de nombre (« Ø 6 120 € », « Prises 3 125 € »).
 */
function thousandsFollow(head: string, price: string): boolean {
  if (!/^\d /.test(price)) return false;
  const word = head.split(" ").at(-1) ?? "";
  if (new RegExp(`\\d\\s*(?:${SIZE}|${ANY_UNIT})$`, "i").test(head)) return true;
  return /^[\p{L}'’-]{3,}$/u.test(word) && !/[sx]$/i.test(word) && !LABEL_ONLY.test(word);
}

type Price = { head: string; link: Link; cents: number; perUnit: QuoteUnit | null; sure: boolean };

/** Prix unitaire à la fin du texte ; « ambigu » quand il y en a un, mais qu'il ne se lit pas. */
function readPrice(text: string): Price | null | "ambigu" {
  const priced = PRICE.exec(text);
  const bare = priced ? null : BARE_PRICE.exec(text);
  const found = priced ?? bare;
  if (!found) return /€|\beuros?\b/i.test(text) ? "ambigu" : null;
  let digits = found[1] ?? "";
  let before = text.slice(0, priced ? priced.index : text.lastIndexOf(digits));
  // « Plaque BA13 180 € », « Câble 3G2,5 120 € » : le premier nombre finit le mot qu'il touche.
  const cut = digits.indexOf(" ") + 1;
  if (cut > 0 && /[\p{L}\d.,]$/u.test(before)) {
    before += digits.slice(0, cut);
    digits = digits.slice(cut);
  }
  if (/[\d.,]$/.test(before)) return "ambigu";
  const linked = readLink(before);
  if (!linked || /€|\beuros?\b/i.test(linked.head)) return "ambigu";
  // « Tube de 12 à 14 » : sans « € », deux nombres reliés par « à » sont un intervalle.
  if (bare && /\d$/.test(linked.head)) return "ambigu";
  const cents = parseEuros(digits);
  if (cents === null || cents > QUOTE_LIMITS.maxUnitPriceCents) return "ambigu";
  const loose = digits.includes(" ") && linked.link === "none";
  if (loose && !thousandsFollow(linked.head, digits)) return "ambigu";
  return { ...linked, cents, perUnit: unitFrom(found[2]), sure: !loose };
}

// ---------------------------------------------------------------------------
// Les autres nombres
// ---------------------------------------------------------------------------

/** Nombre du texte qui peut être la quantité, avec sa place. */
type Amount = {
  start: number;
  end: number;
  quantityMilli: number;
  /** Null : un simple compte (« 3 prises »). */
  unit: QuoteUnit | null;
  sure: boolean;
};
type Amounts = {
  /** « 25 m² », « 3 h », « 1h30 », « 4,2 x 2,5 m² ». */
  firm: Amount[];
  /** « 12 m », « 200 l », « 25 kg ». */
  loose: Amount[];
  /** « x3 », « 3 x ». */
  counts: Amount[];
  /** Nombres sans unité. */
  bare: Amount[];
  /** Un nombre ne s'explique pas. */
  doubt: boolean;
};

const HOLE = "\u0001";

/** Range chaque nombre du texte : quantité possible, ou dimension et numéro, qui ne comptent pas. */
function readAmounts(head: string): Amounts {
  const found: Amounts = { firm: [], loose: [], counts: [], bare: [], doubt: false };
  // Copie du texte : ce qui est lu y laisse un trou de même longueur, les places ne bougent pas.
  let scan = head;

  /** Lit chaque passage qui suit le motif ; `read` renvoie faux pour le laisser au motif suivant. */
  function take(pattern: string, read: (at: Match) => boolean | undefined) {
    const matcher = new RegExp(`(^|[\\s(])(?:${pattern})(?=[\\s,;.)]|$)`, "gi");
    const marks: { start: number; end: number }[] = [];
    for (const m of scan.matchAll(matcher)) {
      const start = (m.index ?? 0) + (m[1] ?? "").length;
      const end = (m.index ?? 0) + m[0].length;
      const groups = m.slice(2).map((g) => g ?? "");
      if (read({ start, end, groups, next: scan.slice(end) }) !== false) marks.push({ start, end });
    }
    for (const { start, end } of marks)
      scan = scan.slice(0, start) + HOLE.repeat(end - start) + scan.slice(end);
  }
  const add = (
    list: Amount[],
    { start, end }: Match,
    quantityMilli: number | null,
    unit: QuoteUnit | null,
    sure = true,
  ): undefined => {
    if (quantityMilli === null) found.doubt = true;
    else list.push({ start, end, quantityMilli, unit, sure });
  };
  /** « 1 200 » en tête est un millier ; derrière un mot, « Chambre 1 200 m² » se lit de deux façons. */
  const plainly = (at: Match, digits: string) => at.start === 0 || !digits.includes(" ");
  const doubt = (): undefined => {
    found.doubt = true;
  };

  // « 2 heures et demie », « 3 h 1/2 ».
  take(`(\\d{1,3})\\s*(${FIRM}|${M}|m)\\s+(?:et\\s+demie?|1/2)`, (at) =>
    add(found.firm, at, Number(at.groups[0]) * 1000 + 500, unitFrom(at.groups[1])),
  );
  // « 1h30 », « 1 h 30 de pose ». « Dépannage 24h24 » n'est pas une durée.
  take(`(\\d{1,3})(\\s*)h(?:eures?)?(\\s*)([0-5]\\d)(?:\\s*min(?:utes?)?)?`, (at) => {
    const [hours, before, after, minutes] = at.groups;
    if (hours === minutes) return;
    const alone = /^\s*$|^\s+(?:de|du|des|d['’])/i.test(at.next);
    const milli = Number(hours) * 1000 + Math.round((Number(minutes) * 1000) / 60);
    // Un tiers d'heure ne tombe pas juste au millième : à relire.
    const sure = Number(minutes) % 3 === 0 && (alone || (before === "" && after === ""));
    return add(found.firm, at, milli, "h", sure);
  });
  // « 1/2 journée ».
  take(`((?:\\d+ )?\\d/\\d)\\s*(${FIRM})`, (at) =>
    add(found.firm, at, parseQuantity(at.groups[0] ?? ""), unitFrom(at.groups[1])),
  );
  // « 4,2 x 2,5 m² » : une surface calculée. « 60x60 m² » n'en est pas une.
  take(`(${PLAIN}(?:\\s*[x×*]\\s*${PLAIN})+)\\s*(${FIRM})`, (at) => {
    const product = at.groups[0] ?? "";
    if (product.split(/[x×*]/i).some((n) => numberOf(n.trim()) >= 30)) return doubt();
    return add(found.firm, at, parseQuantity(product), unitFrom(at.groups[1]));
  });
  // « 60x60 », « 1200 x 1400 », « 3 x 1,5 mm² » : des dimensions. « 5 m x 4 m » : une surface ?
  const side = `${PLAIN}\\s*(?:mm|cm|m)?`;
  take(`(${side}(?:\\s*[x×*]\\s*${side})+[²2]?)`, (at) => {
    const text = at.groups[0] ?? "";
    if (/mm|cm/i.test(text)) return;
    const numbers = text.match(/\d+(?:[.,]\d+)?/g) ?? [];
    const sizes = numbers.every((n) => /^\d+$/.test(n) && Number(n) >= 10) && !/m/i.test(text);
    if (!sizes || at.start === 0) return doubt();
  });
  // « 3 m 50 de plinthe » ; ailleurs, « Porte 2m10 » est une dimension.
  take(`(\\d{1,3})\\s*m\\s*(\\d{2})`, (at) => {
    if (at.start > 0 || !/^\s+(?:de|d['’])/i.test(at.next)) return doubt();
    return add(found.firm, at, parseQuantity(`${at.groups[0]},${at.groups[1]}`), "m");
  });
  // « 1/2 », « 1 1/4 », « 15/21 », « 3/6 l », « 4/16/4 » : un raccord, un débit, un vitrage.
  take(`(?:[12] )?\\d+(?:/\\d+)+(?:\\s*(?:${SIZE}|l))?`, () => undefined);
  // « Prise x3 », « 3 x prises ».
  take(`[x×]\\s*(\\d{1,5})`, (at) =>
    add(found.counts, at, parseQuantity(at.groups[0] ?? ""), null, at.end === head.length),
  );
  take(`(\\d{1,5})\\s*[x×]`, (at) =>
    add(found.counts, at, parseQuantity(at.groups[0] ?? ""), null, at.start === 0),
  );
  // « Porte 83 » : sa largeur.
  take(`portes?\\s+\\d{2,3}`, () => undefined);
  // « RAL 9010 », « chambre 2 » : un numéro, sauf s'il porte sa propre unité (« chambre 12 m² »).
  const measured = new RegExp(`^\\s*(?:${ANY_UNIT}|${SIZE})(?=[\\s,;.)]|$)`, "i");
  take(`${LABEL}\\.?\\s*(${PLAIN})`, (at) => {
    const thousands = /^\d{1,3}$/.test(at.groups[0] ?? "") && /^ \d{3}(?!\d)/.test(at.next);
    return measured.test(at.next) || thousands ? false : undefined;
  });
  take(`(${NUMBER})\\s*(${FIRM})`, (at) => {
    const [digits = "", word] = at.groups;
    const unit = unitFrom(word);
    const cartridge = unit === "ml" && (parseQuantity(digits) ?? 0) >= 100_000 && LIQUID.test(head);
    return add(found.firm, at, parseQuantity(digits), unit, plainly(at, digits) && !cartridge);
  });
  // « 30 min de pose » en tête : une durée que le devis ne compte pas.
  take(`${PLAIN}\\s*(${SIZE})`, (at) =>
    at.start === 0 && /^(?:min|mois|ans?)/i.test(at.groups[0] ?? "") ? doubt() : undefined,
  );
  take(`(${NUMBER})\\s*(${LOOSE})`, (at) => {
    const digits = at.groups[0] ?? "";
    return add(found.loose, at, parseQuantity(digits), unitFrom(at.groups[1]), plainly(at, digits));
  });
  take(`(${NUMBER})`, (at) => {
    const digits = at.groups[0] ?? "";
    const count = parseQuantity(digits);
    // « 06200 », « 1,5 sac », « 12000 » : pas un compte évident.
    const whole = /^[1-9]\d{0,3}$|^[1-9]\d{0,2} \d{3}$/.test(digits);
    return add(found.bare, at, count, null, plainly(at, digits) && whole);
  });
  // Encore là, un nombre est collé à un mot : « BA13 » et « 3G2,5 » passent, « 3prises » non.
  const left = scan.replaceAll(HOLE, " ");
  if (/(?:^|[\s(])(?:\d+(?:\p{L}{3,}|[^\p{L}\d\s])|[^\p{L}\d\s(Øø#°]\S*\d)/u.test(left)) doubt();
  return found;
}

type Match = { start: number; end: number; groups: string[]; next: string };

// ---------------------------------------------------------------------------
// La quantité
// ---------------------------------------------------------------------------

type Quantity = {
  /** Nombre retenu ; null : rien d'écrit, ou rien de sûr. */
  amount: Amount | null;
  /** Rien d'écrit et rien de douteux : la ligne vaut une unité. */
  one: boolean;
  /** Unité commune aux nombres qui se disputent la quantité. */
  unit: QuoteUnit | null;
};

function readQuantity(head: string, price: Price | null): Quantity {
  const { firm, loose, counts, bare, doubt } = readAmounts(head);
  const atStart = (a: Amount) => a.start === 0;
  const atEnd = (a: Amount) => a.end === head.length;
  const after = (a: Amount) => head.slice(a.end);
  const before = (a: Amount) => head.slice(0, a.start);
  const introduced = (a: Amount) => /^\s+(?:de|d['’]|du|des)/i.test(after(a));
  const none = (candidates: readonly Amount[]): Quantity => ({
    amount: null,
    one: false,
    unit:
      candidates.length > 0 && candidates.every((c) => c.unit === candidates[0]?.unit)
        ? (candidates[0]?.unit ?? null)
        : null,
  });

  // « 25 m² x 45 € », « Prises 3 x 22,50 € » : le nombre collé au « x » est la quantité.
  if (price?.link === "times") {
    const all = [...firm, ...loose, ...counts, ...bare];
    const last = all.find(atEnd);
    if (!last || doubt || all.length > 1) return none(all);
    // « Volet 1200 x 480 € » : une dimension, plutôt que 1 200 volets.
    if (last.unit === null && last.quantityMilli >= 100_000) return none([]);
    return { amount: last, one: false, unit: null };
  }

  let unclear = doubt;
  if (WHOLE.test(head)) {
    const flat = firm.find((a) => atStart(a) && a.unit === "forfait");
    if (flat) return { amount: flat, one: false, unit: null };
    // « 2 palettes de carrelage 50 m² » : deux palettes, quoi qu'elles contiennent.
    const wholes = bare.find(atStart);
    if (wholes && new RegExp(`^\\s+${WHOLE_WORDS}`, "i").test(after(wholes)))
      return { amount: wholes, one: false, unit: null };
    const inside = [...firm, ...loose.filter((a) => a.unit === "m")];
    if (inside.some((a) => !atStart(a) && a.unit !== "forfait")) return none([]);
  }
  const candidates = [...firm];
  for (const a of loose) {
    const said = price?.perUnit ? sameUnit(price.perUnit, a.unit ?? "u") : false;
    if (a.unit === "m") {
      if (atStart(a)) candidates.push({ ...a, sure: a.sure && (introduced(a) || said) });
      else if (atEnd(a)) candidates.push({ ...a, sure: a.sure && said });
      else unclear = true;
    } else if (atStart(a) && !introduced(a)) unclear = true;
    else if (atStart(a) || (atEnd(a) && said)) candidates.push(a);
  }

  const word = new RegExp(`^\\s+(?!${SMALL_WORDS}(?:\\s|$))\\p{L}{2,}`, "iu");
  const descriptive = new RegExp(`^\\s+${DESCRIPTIVE}(?:\\s|$)`, "i");
  const counted = (b: Amount) => atStart(b) && word.test(after(b)) && !descriptive.test(after(b));
  const listed = /(?:^|\s)(?:et|ou|à|a|entre)\s+$|[,+&]\s*$/i;
  const tally = [...counts, ...bare.filter(counted)];
  const others = bare.filter((b) => !counted(b));
  const said = candidates.length + tally.length > 0;
  // « Prises 3 à 22,50 € » : un pluriel, trois prises à confirmer.
  const [only] = others;
  if (!said && !unclear && only && others.length === 1 && atEnd(only))
    if (/\p{L}{2,}[sx]\s+$/iu.test(before(only)))
      return { amount: { ...only, sure: false }, one: false, unit: null };
  // Un autre nombre décrit l'article (« 2 meubles vasque 2 tiroirs ») si la quantité est déjà dite.
  if (others.some((b) => !said || !(word.test(after(b)) || atEnd(b)) || listed.test(before(b))))
    unclear = true;

  if (unclear || candidates.length > 1 || tally.length > 1) return none([...candidates, ...tally]);
  const [measure] = candidates;
  const [count] = tally;
  if (measure && count) {
    // « 2 couches de peinture sur 45 m² » ; « 3 tubes PVC 4 m » : trois tubes, à confirmer.
    if (atEnd(measure) && /(?:^|\s)(?:sur|pour|soit)\s+$/i.test(before(measure)))
      return { amount: measure, one: false, unit: null };
    if (measure.unit === "m") return { amount: { ...count, sure: false }, one: false, unit: null };
    return none([measure]);
  }
  const amount = measure ?? count ?? null;
  if (!amount) {
    // « Peinture à 28 €/m² » : un prix au m² sans surface, à donner.
    const each = price?.perUnit ?? null;
    return { amount: null, one: each === null || each === "forfait", unit: null };
  }
  // « Cloison 12 m² BA13 » : la seule mesure du texte, mais au milieu ; à confirmer.
  const edge = atStart(amount) || atEnd(amount);
  return { amount: { ...amount, sure: amount.sure && edge }, one: false, unit: null };
}

// ---------------------------------------------------------------------------
// La ligne
// ---------------------------------------------------------------------------

/** Désignation sans la quantité retirée du texte, ni les petits mots qui l'entouraient. */
function designationWithout(head: string, amount: Amount | null): string {
  let text = head;
  if (amount) {
    const end = head.slice(amount.end);
    text =
      amount.start === 0
        ? end.replace(/^\s*(?:de\s+la\s+|de\s+l['’]|de\s+|d['’]|du\s+|des\s+)/i, "")
        : `${head.slice(0, amount.start).trimEnd()} ${end.trimStart()}`;
  }
  text = text
    .replace(/^[\s,:–-]+|[\s,:–-]+$/g, "")
    .replace(/\s*\(\s*\)/g, "")
    // « … sur 45 m² » : la quantité retirée, le petit mot qui l'annonçait part avec elle.
    .replace(/\s+(?:sur|pour|de|soit|environ)$/i, "")
    .slice(0, QUOTE_LIMITS.designationMaxLength);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Lit une ligne tapée d'un trait : « 3 prises Legrand à 22,50 € », « Pose carrelage 25 m² à 45 € »,
 * « 3 h de pose à 55 € ». Null s'il n'y a rien à comprendre, si le prix se lit de deux façons ou
 * s'il est TTC (le devis est en HT).
 */
export function parseQuickLine(text: string): QuickLine | null {
  let rest = text
    // Une espace insécable entre des chiffres sépare toujours des milliers.
    .replace(/(\d)[\u00a0\u202f](?=\d{3}(?!\d))/g, "$1")
    .replace(/\s+/g, " ")
    .replace(SPOKEN_CENTS, "$1$2,$3 €")
    .trim();
  if (!rest || /\bttc\b/i.test(rest) || DEDUCTION.test(rest)) return null;
  const spoken = COUNT_WORDS.findIndex((w) => new RegExp(`^(?:${w})\\s`, "i").test(rest));
  if (spoken >= 0) rest = rest.replace(/^\S+/, String(spoken + 1));

  const price = readPrice(rest);
  if (price === "ambigu") return null;
  const head = price ? price.head : rest;
  const read = readQuantity(head, price);
  const perUnit = price?.perUnit ?? null;
  let { amount } = read;
  // Un prix à l'heure pour une quantité en m² : l'un des deux n'est pas ce qu'on croit.
  const mismatch = amount !== null && perUnit !== null && !sameUnit(amount.unit ?? "u", perUnit);
  if (mismatch) amount = null;
  if (!price && !amount) return null;
  // « 3 prises pour 67,50 € » : le prix des trois, pas le prix d'une.
  if (price?.link === "total" && !read.one && amount?.quantityMilli !== 1000) return null;

  const quantityMilli = amount ? amount.quantityMilli : read.one ? 1000 : null;
  if (quantityMilli !== null && quantityMilli > QUOTE_LIMITS.maxQuantityMilli) return null;
  const designation = designationWithout(head, amount);
  // Une désignation contient au moins un vrai mot (« 22,50 € » ou « 3 u » n'en ont pas).
  if (!/\p{L}{2,}/u.test(designation)) return null;

  const saidUnit = perUnit ?? (amount ? (amount.unit ?? "u") : read.unit);
  const guessed = guessLineType(designation) ?? "materiel";
  const timed = saidUnit === "h" || saidUnit === "jour";
  const type = guessed === "materiel" && timed ? "main_oeuvre" : guessed;
  return {
    designation,
    quantityMilli,
    unit: saidUnit ?? (type === "materiel" ? "u" : "forfait"),
    unitSaid: saidUnit !== null,
    unitPriceHtCents: price?.cents ?? null,
    type,
    complete: price !== null && price.sure && quantityMilli !== null && (amount?.sure ?? true),
  };
}
