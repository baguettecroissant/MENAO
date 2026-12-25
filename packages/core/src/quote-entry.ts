/**
 * Saisie rapide d'une ligne de devis (F-377) : ce que l'artisan tape est lu sur place, sans IA ni
 * réseau. « 3 prises Legrand à 22,50 € » devient une quantité, une désignation et un prix ; ses
 * articles les plus utilisés sont proposés d'abord. Rien n'est jamais appliqué sans son accord.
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
// « 3 prises Legrand à 22,50 € »
// ---------------------------------------------------------------------------

export type QuickLine = {
  designation: string;
  quantityMilli: number;
  unit: QuoteUnit;
  /** Prix unitaire HT ; null : quantité comprise, prix à donner. */
  unitPriceHtCents: number | null;
  type: QuoteLineType;
};

const NUMBER = "\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,3})?|\\d+(?:[.,]\\d{1,3})?";
const M = "m(?:è|e)tres?";
/** Mots d'une unité, du plus long au plus court. */
const UNIT_WORDS: readonly (readonly [QuoteUnit, string])[] = [
  ["m2", `${M}\\s+carr(?:é|e)s?|m²|m2`],
  ["m3", `${M}\\s+cubes?|m³|m3`],
  ["ml", `${M}\\s+lin(?:é|e)aires?|ml`],
  ["m", `${M}|m`],
  ["h", "heures?|h"],
  ["jour", "journ(?:é|e)es?|jours?|j"],
  ["kg", "kilogrammes?|kilos?|kg"],
  ["l", "litres?|l"],
  ["forfait", "forfaits?"],
  ["u", "unit(?:é|e)s?|pcs?|u"],
];
const unitPattern = (units: readonly (readonly [QuoteUnit, string])[]) =>
  units.map(([, words]) => words).join("|");
const ANY_UNIT = unitPattern(UNIT_WORDS);
/** Derrière une désignation, « 200 l » ou « 25 kg » est une contenance, pas une quantité. */
const TRAILING_UNIT = unitPattern(UNIT_WORDS.filter(([u]) => u !== "l" && u !== "kg"));
/** Mots qui suivent un nombre sans être une désignation : dimensions, puissances, durées. */
const NOT_A_NOUN =
  "mm|cm|dm|km|mm2|mm²|cm2|cm²|w|kw|kwh|v|va|a|ma|ah|bars?|pa|btu|pouces?|ans?|mois|x|en|er|e|et|à";

const PRICE = new RegExp(
  `(?:^|\\s)(?:(?:à|a|@|:|-|–)\\s*)?(${NUMBER})\\s*(?:€|euros?|eur)(?:\\s*(?:ht|hors\\s+taxes?))?` +
    `(?:\\s*(?:/|par|le|la|l['’]|de\\s+l['’]|du|de\\s+la)?\\s*(${ANY_UNIT}|pi(?:è|e)ce))?\\s*$`,
  "i",
);
const BARE_PRICE = new RegExp(`\\s(?:à|a|@)\\s*(${NUMBER})\\s*$`, "i");
const LEADING_UNIT = new RegExp(
  `^(${NUMBER})\\s*(${ANY_UNIT})(?=\\s|$)\\s*(?:de\\s+la\\s+|de\\s+l['’]|de\\s+|d['’]|du\\s+|des\\s+)?(.*)$`,
  "i",
);
const LEADING_COUNT = new RegExp(
  `^(\\d{1,4})\\s+(?!(?:${NOT_A_NOUN})(?:\\s|$))(\\p{L}{2,}.*)$`,
  "iu",
);
const TRAILING_QUANTITY = new RegExp(`^(.*\\S)\\s+(${NUMBER})\\s*(${TRAILING_UNIT})$`, "i");
const TRAILING_COUNT = /^(.*\S)\s+[x×]\s*(\d{1,4})$/i;
/** « 22 euros 50 », « 129€90 » : l'écriture de la dictée du téléphone. */
const SPOKEN_CENTS = /(\d)\s*(?:€|euros?)\s*(\d{2})(?=\s|$)/gi;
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
  if (/^pi(?:è|e)ce$/i.test(word)) return "u";
  return UNIT_WORDS.find(([, words]) => new RegExp(`^(?:${words})$`, "i").test(word))?.[0] ?? null;
}

/**
 * Lit une ligne tapée d'un trait : « 3 prises Legrand à 22,50 € », « Pose carrelage 25 m² à 45 € »,
 * « 3 h de pose à 55 € ». Null s'il n'y a ni quantité ni prix à comprendre, ou pour un prix TTC (le
 * devis est en HT). Une dimension (« 14 mm », « 200 l », « 60x60 ») n'est jamais une quantité.
 */
export function parseQuickLine(text: string): QuickLine | null {
  let rest = text.replace(/\s+/g, " ").replace(SPOKEN_CENTS, "$1,$2 €").trim();
  if (!rest || /\bttc\b/i.test(rest)) return null;
  const spoken = COUNT_WORDS.findIndex((w) => new RegExp(`^(?:${w})\\s`, "i").test(rest));
  if (spoken >= 0) rest = rest.replace(/^\S+/, String(spoken + 1));

  let cents: number | null = null;
  let perUnit: QuoteUnit | null = null;
  const priced = PRICE.exec(rest) ?? BARE_PRICE.exec(rest);
  if (priced) {
    cents = parseEuros(priced[1] ?? "");
    if (cents === null || cents > QUOTE_LIMITS.maxUnitPriceCents) return null;
    perUnit = unitFrom(priced[2]);
    rest = rest.slice(0, priced.index).trim();
  }

  let quantityMilli: number | null = null;
  let unit: QuoteUnit | null = null;
  const leading = LEADING_UNIT.exec(rest);
  const trailing = leading ? null : TRAILING_QUANTITY.exec(rest);
  const times = leading || trailing ? null : TRAILING_COUNT.exec(rest);
  const count = leading || trailing || times ? null : LEADING_COUNT.exec(rest);
  if (leading) {
    quantityMilli = parseQuantity(leading[1] ?? "");
    unit = unitFrom(leading[2]);
    rest = leading[3] ?? "";
  } else if (trailing) {
    quantityMilli = parseQuantity(trailing[2] ?? "");
    unit = unitFrom(trailing[3]);
    rest = trailing[1] ?? "";
  } else if (times) {
    quantityMilli = parseQuantity(times[2] ?? "");
    unit = "u";
    rest = times[1] ?? "";
  } else if (count) {
    quantityMilli = parseQuantity(count[1] ?? "");
    unit = "u";
    rest = count[2] ?? "";
  }
  if (cents === null && quantityMilli === null) return null;
  if (quantityMilli !== null && quantityMilli > QUOTE_LIMITS.maxQuantityMilli) return null;

  const designation = rest
    .replace(/^[\s,:–-]+|[\s,:–-]+$/g, "")
    // « … sur 45 m² » : la quantité retirée, le petit mot qui l'annonçait part avec elle.
    .replace(/\s+(?:sur|pour|de|soit|environ)$/i, "")
    .slice(0, 200);
  // Une désignation contient au moins un vrai mot (« 22,50 € » ou « 3 u » n'en ont pas).
  if (!/\p{L}{2,}/u.test(designation)) return null;
  const guessed = guessLineType(designation) ?? "materiel";
  const measured = perUnit ?? unit;
  const type =
    guessed === "materiel" && (measured === "h" || measured === "jour") ? "main_oeuvre" : guessed;
  return {
    designation: designation.charAt(0).toUpperCase() + designation.slice(1),
    quantityMilli: quantityMilli ?? 1000,
    unit: unit ?? perUnit ?? (type === "materiel" ? "u" : "forfait"),
    unitPriceHtCents: cents,
    type,
  };
}

// ---------------------------------------------------------------------------
// « Mes articles » : les plus utilisés en haut
// ---------------------------------------------------------------------------

/** Mot comparé sans son pluriel : « prises » retrouve « Prise de courant ». */
const singular = (word: string) => (word.length > 3 ? word.replace(/[sx]$/, "") : word);

const matcher = (query: string) => {
  const words = normalizeDesignation(query).split(" ").filter(Boolean).map(singular);
  return (designation: string) => {
    const key = normalizeDesignation(designation);
    return words.length > 0 && words.every((w) => key.includes(w));
  };
};

export type FrequentLine<L> = {
  /** La ligne telle qu'écrite dans le devis le plus récent qui la contient. */
  line: L;
  /** Nombre de devis qui la contiennent. */
  count: number;
  sentOn: string;
};

/** Articles des devis envoyés, les plus utilisés d'abord, puis les plus récents. */
export function frequentLines<L extends { designation: string }>(
  past: readonly { sentOn: string; lines: readonly L[] }[],
  { query = "", max = 50 }: { query?: string; max?: number } = {},
): FrequentLine<L>[] {
  const matches = query.trim() ? matcher(query) : () => true;
  const found = new Map<string, FrequentLine<L>>();
  for (const quote of past) {
    const seen = new Set<string>();
    for (const line of quote.lines) {
      const key = normalizeDesignation(line.designation);
      if (!key || seen.has(key) || !matches(line.designation)) continue;
      seen.add(key);
      const known = found.get(key);
      if (!known) found.set(key, { line, count: 1, sentOn: quote.sentOn });
      else {
        known.count += 1;
        if (quote.sentOn > known.sentOn) Object.assign(known, { line, sentOn: quote.sentOn });
      }
    }
  }
  return [...found.values()]
    .sort(
      (a, b) =>
        b.count - a.count ||
        (a.sentOn === b.sentOn
          ? a.line.designation.localeCompare(b.line.designation, "fr")
          : a.sentOn < b.sentOn
            ? 1
            : -1),
    )
    .slice(0, max);
}

export type ArticlePick<W, L> =
  { kind: "work"; work: W; count: number } | { kind: "past"; line: L; count: number };

/**
 * « Mes articles » en une seule liste : les plus utilisés dans ses devis d'abord, puis le reste de
 * sa bibliothèque dans l'ordre alphabétique. Un ouvrage de la bibliothèque remplace la ligne du
 * même nom : son prix du jour et son coût privé comptent.
 */
export function articlePicks<W extends { designation: string }, L extends { designation: string }>({
  works,
  past,
  query = "",
}: {
  works: readonly W[];
  past: readonly { sentOn: string; lines: readonly L[] }[];
  query?: string;
}): ArticlePick<W, L>[] {
  const matches = query.trim() ? matcher(query) : () => true;
  const byName = new Map(works.map((w) => [normalizeDesignation(w.designation), w]));
  const used = frequentLines(past, { query, max: Infinity }).map((f): ArticlePick<W, L> => {
    const key = normalizeDesignation(f.line.designation);
    const work = byName.get(key);
    byName.delete(key);
    return work
      ? { kind: "work", work, count: f.count }
      : { kind: "past", line: f.line, count: f.count };
  });
  const rest = [...byName.values()]
    .filter((w) => matches(w.designation))
    .sort((a, b) => a.designation.localeCompare(b.designation, "fr"))
    .map((work): ArticlePick<W, L> => ({ kind: "work", work, count: 0 }));
  return [...used, ...rest];
}

export type LineSuggestion<W, L> =
  /** Ce qui vient d'être tapé, compris : « 3 prises à 22,50 € ». */
  | { kind: "quick"; line: QuickLine }
  /** Ouvrage de sa bibliothèque. */
  | { kind: "work"; work: W }
  /** Ligne de ses devis, avec le nombre de devis qui la contiennent. */
  | { kind: "past"; line: L; count: number };

/** Nombre de propositions sous la désignation. */
export const LINE_SUGGESTIONS_MAX = 5;

/**
 * Propositions pendant la frappe d'une désignation, sans attendre le réseau : la ligne comprise,
 * les ouvrages de la bibliothèque, puis les lignes de ses devis, les plus utilisées d'abord.
 */
export function suggestQuoteLines<
  W extends { designation: string },
  L extends { designation: string },
>(
  text: string,
  {
    works,
    past,
    max = LINE_SUGGESTIONS_MAX,
  }: {
    works: readonly W[];
    past: readonly { sentOn: string; lines: readonly L[] }[];
    max?: number;
  },
): LineSuggestion<W, L>[] {
  if (text.trim().length < 2) return [];
  const quick = parseQuickLine(text);
  const query = quick?.designation ?? text;
  const matches = matcher(query);
  const start = normalizeDesignation(query);
  const first = (d: string) => (normalizeDesignation(d).startsWith(start) ? 0 : 1);
  const found = works
    .filter((w) => matches(w.designation))
    .sort((a, b) => first(a.designation) - first(b.designation));
  const taken = new Set(found.map((w) => normalizeDesignation(w.designation)));
  const lines = frequentLines(past, { max: Infinity }).filter(
    (f) => matches(f.line.designation) && !taken.has(normalizeDesignation(f.line.designation)),
  );
  return [
    ...(quick ? [{ kind: "quick" as const, line: quick }] : []),
    ...found.map((work) => ({ kind: "work" as const, work })),
    ...lines.map((f) => ({ kind: "past" as const, line: f.line, count: f.count })),
  ].slice(0, max);
}

// ---------------------------------------------------------------------------
// Ranger les lignes
// ---------------------------------------------------------------------------

const sectionOf = (line: { section?: string | null }) => line.section?.trim() || undefined;

/**
 * Monte (−1) ou descend (+1) une ligne ; à la limite d'une partie, elle entre d'abord dans la partie
 * voisine, à sa place. Au bout du devis, rien ne bouge.
 */
export function moveQuoteLine<L extends { section?: string | null }>(
  lines: readonly L[],
  index: number,
  direction: -1 | 1,
): L[] {
  const out = [...lines];
  const line = out[index];
  const neighbour = out[index + direction];
  if (!line || !neighbour) return out;
  if (sectionOf(line) !== sectionOf(neighbour)) {
    out[index] = { ...line, section: sectionOf(neighbour) };
  } else {
    out[index] = neighbour;
    out[index + direction] = line;
  }
  return out;
}

/** Nouvelle ligne : à la fin de sa partie si elle existe, sinon à la fin du devis. */
export function insertQuoteLine<L extends { section?: string | null }>(
  lines: readonly L[],
  line: L,
): L[] {
  const section = sectionOf(line);
  const at = section ? lines.map(sectionOf).lastIndexOf(section) : -1;
  return at < 0 ? [...lines, line] : [...lines.slice(0, at + 1), line, ...lines.slice(at + 1)];
}

/** Rangée de l'écran « Ranger » : le titre d'une partie, ou une ligne du devis. */
export type QuoteRow = { kind: "section"; title: string | null } | { kind: "line"; index: number };

/**
 * Lignes du devis avec le titre de chaque partie, dans l'ordre affiché. Des lignes sans partie au
 * milieu des autres reçoivent leur propre rangée (titre nul), sinon elles se liraient dans la
 * partie du dessus ; un devis sans aucune partie n'a que ses lignes.
 */
export function quoteRows(lines: readonly { section?: string | null }[]): QuoteRow[] {
  const rows: QuoteRow[] = [];
  lines.forEach((line, index) => {
    const section = sectionOf(line);
    const previous = index > 0 ? sectionOf(lines[index - 1] ?? {}) : undefined;
    if (section !== previous) rows.push({ kind: "section", title: section ?? null });
    rows.push({ kind: "line", index });
  });
  return rows;
}

/**
 * Dépose une ligne ailleurs : `from` et `to` sont des places dans `quoteRows`. La ligne prend la
 * partie dont le titre la précède ; les titres ne bougent pas, une partie vidée disparaît.
 */
export function dropQuoteRow<L extends { section?: string | null }>(
  lines: readonly L[],
  from: number,
  to: number,
): L[] {
  const rows = quoteRows(lines);
  const moved = rows[from];
  if (moved?.kind !== "line" || from === to) return [...lines];
  rows.splice(from, 1);
  rows.splice(Math.min(Math.max(to, 0), rows.length), 0, moved);
  let section: string | undefined;
  return rows.flatMap((row) => {
    if (row.kind === "section") {
      section = row.title ?? undefined;
      return [];
    }
    const line = lines[row.index];
    if (!line) return [];
    return [sectionOf(line) === section ? line : { ...line, section }];
  });
}
