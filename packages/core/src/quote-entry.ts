/**
 * Aide à la saisie d'un devis (F-377) : les articles les plus utilisés proposés d'abord, et les
 * lignes à ranger. La ligne tapée d'un trait est lue par `quick-line.ts`. Rien n'est jamais appliqué
 * sans l'accord de l'artisan.
 */
import { type SearchableWork, searchWorks, type WorkIndex } from "./catalogue-search";
import { type QuickLine, parseQuickLine } from "./quick-line";
import { normalizeDesignation } from "./quote-draft";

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

type Article = { designation: string; unit?: string | null; unitLabel?: string | null };

/** Même article : même nom, même unité. « Main d'œuvre » à l'heure et au jour sont deux articles. */
const articleKey = (a: Article) =>
  `${normalizeDesignation(a.designation)}|${a.unitLabel || a.unit || ""}`;

export type FrequentLine<L> = {
  /** La ligne telle qu'écrite dans le devis le plus récent qui la contient. */
  line: L;
  /** Nombre de devis qui la contiennent. */
  count: number;
  sentOn: string;
};

/** Articles des devis envoyés, les plus utilisés d'abord, puis les plus récents. */
export function frequentLines<L extends Article>(
  past: readonly { sentOn: string; lines: readonly L[] }[],
  { query = "", max = 50 }: { query?: string; max?: number } = {},
): FrequentLine<L>[] {
  const matches = query.trim() ? matcher(query) : () => true;
  const found = new Map<string, FrequentLine<L>>();
  for (const quote of past) {
    const seen = new Set<string>();
    for (const line of quote.lines) {
      const key = articleKey(line);
      if (!line.designation.trim() || seen.has(key) || !matches(line.designation)) continue;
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
 * sa bibliothèque dans l'ordre alphabétique. Un ouvrage de la bibliothèque remplace la même ligne
 * d'un devis : son prix du jour et son coût privé comptent.
 */
export function articlePicks<W extends Article, L extends Article>({
  works,
  past,
  query = "",
}: {
  works: readonly W[];
  past: readonly { sentOn: string; lines: readonly L[] }[];
  query?: string;
}): ArticlePick<W, L>[] {
  const matches = query.trim() ? matcher(query) : () => true;
  const rest = new Set(works);
  const byKey = new Map(works.map((w) => [articleKey(w), w]));
  const used = frequentLines(past, { query, max: Infinity }).map((f): ArticlePick<W, L> => {
    const work = byKey.get(articleKey(f.line));
    if (!work) return { kind: "past", line: f.line, count: f.count };
    rest.delete(work);
    return { kind: "work", work, count: f.count };
  });
  const unused = [...rest]
    .filter((w) => matches(w.designation))
    .sort((a, b) => a.designation.localeCompare(b.designation, "fr"))
    .map((work): ArticlePick<W, L> => ({ kind: "work", work, count: 0 }));
  return [...used, ...unused];
}

export type LineSuggestion<W, L, M = never> =
  /** Ce qui vient d'être tapé, compris : « 3 prises à 22,50 € ». */
  | { kind: "quick"; line: QuickLine }
  /** Ouvrage de sa bibliothèque. */
  | { kind: "work"; work: W }
  /** Ligne de ses devis, avec le nombre de devis qui la contiennent. */
  | { kind: "past"; line: L; count: number }
  /** Ouvrage de la bibliothèque MENAO, à ses prix (F-378) ; absent sans catalogue. */
  | ([M] extends [never] ? never : { kind: "menao"; work: M });

/** Nombre de propositions sous la désignation. */
export const LINE_SUGGESTIONS_MAX = 5;
/** Places gardées à la bibliothèque MENAO quand ses propres articles suffiraient à remplir. */
const MENAO_SEATS = 2;

/**
 * Propositions pendant la frappe d'une désignation, sans attendre le réseau : la ligne comprise,
 * les ouvrages de la bibliothèque, les lignes de ses devis, les plus utilisées d'abord, puis la
 * bibliothèque MENAO.
 */
export function suggestQuoteLines<
  W extends Article,
  L extends Article,
  M extends Article & SearchableWork = never,
>(
  text: string,
  {
    works,
    past,
    menao = null,
    max = LINE_SUGGESTIONS_MAX,
  }: {
    works: readonly W[];
    past: readonly { sentOn: string; lines: readonly L[] }[];
    menao?: WorkIndex<M> | null;
    max?: number;
  },
): LineSuggestion<W, L, M>[] {
  if (text.trim().length < 2) return [];
  const quick = parseQuickLine(text);
  const query = quick?.designation ?? text;
  const matches = matcher(query);
  const start = normalizeDesignation(query);
  const first = (d: string) => (normalizeDesignation(d).startsWith(start) ? 0 : 1);
  const found = works
    .filter((w) => matches(w.designation))
    .sort((a, b) => first(a.designation) - first(b.designation));
  const taken = new Set(found.map(articleKey));
  const lines = frequentLines(past, { max: Infinity }).filter(
    (f) => matches(f.line.designation) && !taken.has(articleKey(f.line)),
  );
  const own: LineSuggestion<W, L, M>[] = [
    ...(quick ? [{ kind: "quick" as const, line: quick }] : []),
    ...found.map((work) => ({ kind: "work" as const, work })),
    ...lines.map((f) => ({ kind: "past" as const, line: f.line, count: f.count })),
  ];
  if (!menao) return own.slice(0, max);
  for (const f of lines) taken.add(articleKey(f.line));
  const shared = searchWorks(menao, query, max + taken.size)
    .filter((work) => !taken.has(articleKey(work)))
    // Le type garantit un catalogue ici ; TypeScript ne sait pas le lire dans un type conditionnel.
    .map((work) => ({ kind: "menao", work }) as LineSuggestion<W, L, M>);
  return [...own.slice(0, max - Math.min(MENAO_SEATS, shared.length)), ...shared].slice(0, max);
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
