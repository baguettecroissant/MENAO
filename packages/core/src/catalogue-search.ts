/**
 * Recherche dans la bibliothèque d'ouvrages MENAO (F-378, ADR 0548), sans réseau : l'artisan tape
 * « placo hydro », « prise 16a » ou « cloisson », les bons ouvrages sortent, les plus proches
 * d'abord. La même mesure choisit les ouvrages montrés au modèle pour une demande de travaux.
 * Autonome (aucun import) : lu tel quel par les fonctions Deno.
 */

export type SearchableWork = {
  designation: string;
  description?: string | null;
  family?: string | null;
  /** Mots du chantier, abréviations, marques passées dans le langage. */
  keywords?: readonly string[] | null;
  reference?: string | null;
  /** Ouvrage courant du métier : devant à ressemblance égale. */
  essential?: boolean | null;
};

const UNITS =
  /(\d) (a|w|kw|kwc|v|va|kva|mm2|cm2|m2|m3|mm|cm|dm|m|l|kg|g|ml|btu|bars?|pouces?|poles?|voies?)(?![a-z0-9])/g;

/** Texte comparable : sans accents ni ponctuation, « 16 A » et « 2,5 mm² » en un seul mot. */
export function searchText(value: string): string {
  const plain = value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae");
  // Le plus souvent, aucun chiffre : les règles des mesures sont inutiles.
  if (!/[\d²³]/.test(plain)) return plain.replace(/[^a-z]+/g, " ").trim();
  return plain
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/(\d),(?=\d)/g, "$1.")
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/(^|[^0-9])\.|\.(?=[^0-9]|$)/g, "$1 ")
    .replace(/\s+/g, " ")
    .replace(UNITS, "$1$2")
    .trim();
}

/** Mot sans son pluriel : « prises » et « prise », « tuyaux » et « tuyau ». */
const singular = (word: string) =>
  word.length > 3 && !/\d/.test(word) ? word.replace(/[sx]$/, "") : word;

/** Petits mots sans poids dans une recherche. */
const STOP = new Set(
  "a au aux avec ce ces cet cette d dans de des du elle en et eux il j je l la le les leur m ma me mes mon n ne nos notre nous on ou par pas pour qu que qui s sa se ses si son sur t ta te tes ton tu un une vos votre vous y"
    .split(" ")
    .map(singular),
);

/** Mots des demandes qui ne désignent aucun travail. */
const CHATTER = new Set(
  "bonjour bonsoir merci cordialement voudrais souhaite souhaiterais aimerais besoin faire fait refaire travaux devis chantier maison appartement logement environ possible svp urgent actuellement ancien ancienne neuf neuve nouveau nouvelle tout toute tous toutes plus moins tres bien etre avoir sont est etait sera ainsi afin donc mais comme chez entre sous sans apres avant aussi autre autres petit petite grand grande deux trois quatre cinq six sept huit neuf dix"
    .split(" ")
    .map(singular),
);

/** « 3g 2.5mm2 » : la section s'écrit collée ou non. */
const joinSections = (words: readonly string[]) => {
  const out: string[] = [];
  for (const word of words) {
    const last = out.at(-1);
    if (last && /^\d+g$/.test(last) && /^\d/.test(word)) out[out.length - 1] = last + word;
    else out.push(word);
  }
  return out;
};
const wordsOf = (text: string) =>
  joinSections(text.split(" ").filter(Boolean).map(singular)).filter((w) => !STOP.has(w));
const meaning = (value: string) => wordsOf(searchText(value));

/** Mots d'un texte rendu par `searchText` qui désignent un ouvrage, au singulier. */
export const textWords = (text: string): string[] =>
  wordsOf(text).filter((word) => !CHATTER.has(word));
/** La même chose, d'un texte tel qu'il est écrit. */
export const workWords = (value: string): string[] => textWords(searchText(value));

type Entry = {
  title: string[];
  keywords: string[];
  family: string[];
  description: string[];
};

export type WorkIndex<W extends SearchableWork> = {
  works: readonly W[];
  entries: readonly Entry[];
  /** Nombre d'ouvrages qui contiennent chaque mot de leur nom ou de leurs mots-clés. */
  frequency: ReadonlyMap<string, number>;
};

/**
 * Prépare la recherche une fois pour toutes ; la frappe suit ensuite sans attendre. `described` :
 * lire aussi les descriptifs, la partie la plus longue.
 */
export function indexWorks<W extends SearchableWork>(
  works: readonly W[],
  { described = true }: { described?: boolean } = {},
): WorkIndex<W> {
  const frequency = new Map<string, number>();
  const entries = works.map((w): Entry => {
    const entry = {
      title: meaning(w.designation),
      keywords: meaning([...(w.keywords ?? []), w.reference ?? ""].join(" ")),
      family: meaning(w.family ?? ""),
      description: described ? meaning(w.description ?? "") : [],
    };
    for (const word of new Set([...entry.title, ...entry.keywords])) {
      frequency.set(word, (frequency.get(word) ?? 0) + 1);
    }
    return entry;
  });
  return { works, entries, frequency };
}

/**
 * Plusieurs métiers cherchés ensemble, chacun préparé une seule fois (sur un téléphone, préparer
 * tout le catalogue d'un bloc se verrait). `except` : ouvrages laissés de côté, par code.
 */
export function mergeWorkIndexes<W extends SearchableWork & { code: string }>(
  indexes: readonly WorkIndex<W>[],
  except: ReadonlySet<string> = new Set(),
): WorkIndex<W> {
  const only = indexes[0];
  if (indexes.length === 1 && only && except.size === 0) return only;
  const frequency = new Map<string, number>();
  const works: W[] = [];
  const entries: Entry[] = [];
  for (const index of indexes) {
    for (const [word, count] of index.frequency) {
      frequency.set(word, (frequency.get(word) ?? 0) + count);
    }
    index.works.forEach((work, at) => {
      const entry = index.entries[at];
      if (!entry || except.has(work.code)) return;
      works.push(work);
      entries.push(entry);
    });
  }
  return { works, entries, frequency };
}

/** Poids d'un mot cherché dans un champ : mot entier, début de mot, puis morceau de mot. */
function wordScore(words: readonly string[], asked: string, exact: number, start: number): number {
  let best = 0;
  for (const word of words) {
    if (word === asked) return exact;
    if (word.startsWith(asked)) best = Math.max(best, start);
    else if (asked.length >= 4 && word.includes(asked)) best = Math.max(best, start / 2);
  }
  return best;
}

const entryScore = (entry: Entry, asked: string) =>
  Math.max(
    wordScore(entry.title, asked, 10, 8),
    wordScore(entry.keywords, asked, 9, 6),
    wordScore(entry.family, asked, 4, 3),
    wordScore(entry.description, asked, 2, 1),
  );

/**
 * Ouvrages d'une recherche courte écrite par le chat : ceux qui répondent à tous les mots, puis
 * ceux qui en nomment l'essentiel. Rien d'approchant : rien, jamais un ouvrage au hasard.
 */
export function closeWorks<W extends SearchableWork>(
  index: WorkIndex<W>,
  text: string,
  max: number,
): W[] {
  // « 60x60 » répond à « 60 x 60 cm » comme à « 60x60 ».
  const query = text.replace(/(\d)\s*[x×]\s*(?=\d)/gi, "$1 ");
  const exact = searchWorks(index, query, max);
  const near = relevantWorks(index, query, max, false, 0.45).filter((w) => !exact.includes(w));
  // Tous les mots se trouvent aussi dans un forfait complet : l'ouvrage simple garde sa place.
  return [...exact.slice(0, Math.max(max - near.length, Math.ceil(max / 2))), ...near].slice(
    0,
    max,
  );
}

/** Lettres à changer, ajouter, ôter ou échanger pour passer d'un mot à l'autre, `max` au plus. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + change);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, (previous[j - 2] ?? 0) + 1);
      }
      next.push(value);
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
    previous = row;
    row = next;
  }
  return row[b.length] ?? max + 1;
}

/** Mot connu le plus proche d'un mot mal tapé ; rien pour un mot court ou un nombre. */
function closest(asked: string, frequency: ReadonlyMap<string, number>): string | null {
  if (asked.length < 5 || /\d/.test(asked)) return null;
  const max = asked.length >= 8 ? 2 : 1;
  let best: { word: string; gap: number; count: number } | null = null;
  for (const [word, count] of frequency) {
    if (word.length < 4 || /\d/.test(word)) continue;
    const gap = distance(asked, word, best ? best.gap : max);
    if (gap > max) continue;
    if (!best || gap < best.gap || (gap === best.gap && count > best.count)) {
      best = { word, gap, count };
    }
  }
  return best?.word ?? null;
}

function rank<W extends SearchableWork>(
  index: WorkIndex<W>,
  asked: readonly string[],
  max: number,
): W[] {
  const found: { work: W; score: number; at: number }[] = [];
  index.entries.forEach((entry, at) => {
    const work = index.works[at];
    if (!work) return;
    let score = 0;
    for (const word of asked) {
      const s = entryScore(entry, word);
      if (s === 0) return;
      score += s;
    }
    // Un nom qui commence par ce que l'on cherche, puis les ouvrages les plus courants.
    if (asked[0] && entry.title[0]?.startsWith(asked[0])) score += 1;
    if (work.essential) score += 1.5;
    found.push({ work, score, at });
  });
  return found
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, max)
    .map((f) => f.work);
}

/**
 * Ouvrages qui répondent à tous les mots tapés, les plus proches d'abord. Quand rien ne
 * correspond, une faute de frappe est rattrapée avec le mot connu le plus proche.
 */
export function searchWorks<W extends SearchableWork>(
  index: WorkIndex<W>,
  query: string,
  max = Infinity,
): W[] {
  const asked = [...new Set(meaning(query.slice(0, 120)))];
  if (asked.length === 0) return [];
  const found = rank(index, asked, max);
  if (found.length > 0) return found;
  const known = (word: string) => index.entries.some((entry) => entryScore(entry, word) > 0);
  const repaired = asked.map((word) =>
    known(word) ? word : (closest(word, index.frequency) ?? word),
  );
  return repaired.some((word, i) => word !== asked[i]) ? rank(index, repaired, max) : [];
}

/**
 * Ouvrages utiles à une demande écrite en phrases (« refaire les toilettes, deux prises en
 * plus ») : un mot rare pèse plus qu'un mot fréquent. Complété par les ouvrages les plus courants,
 * sauf si `fill` est faux. `share` : part de la demande, au poids de ses mots, qu'un ouvrage doit
 * nommer ; « pose » seul ne rapproche pas un bloc-porte d'un parquet.
 */
export function relevantWorks<W extends SearchableWork>(
  index: WorkIndex<W>,
  text: string,
  max: number,
  fill = true,
  share = 0,
): W[] {
  const asked = [...new Set(meaning(text.slice(0, 8000)))].filter(
    (word) => word.length >= 2 && !CHATTER.has(word),
  );
  const total = index.works.length;
  const weight = new Map(
    asked.map((word) => [word, Math.log(1 + total / (index.frequency.get(word) ?? 1))]),
  );
  const least = share * asked.reduce((sum, word) => sum + (weight.get(word) ?? 0), 0);
  const same = (words: readonly string[], word: string) =>
    words.some(
      (w) =>
        w === word ||
        (word.length >= 5 && (w.startsWith(word) || (word.startsWith(w) && w.length >= 5))),
    );
  const scored: { work: W; score: number; at: number }[] = [];
  index.entries.forEach((entry, at) => {
    const work = index.works[at];
    if (!work) return;
    let score = 0;
    let named = 0;
    let said = 0;
    for (const word of asked) {
      const w = weight.get(word) ?? 0;
      if (same(entry.title, word) || same(entry.keywords, word)) {
        score += w;
        said += w;
        named += 1;
      } else if (same(entry.family, word)) score += w * 0.3;
      else if (same(entry.description, word)) score += w * 0.15;
    }
    if (named === 0 || said < least) return;
    // À mots égaux, un nom court est plus proche de la demande qu'une variante très précise.
    score = score / Math.sqrt(4 + entry.title.length) + (work.essential ? 0.15 : 0);
    scored.push({ work, score, at });
  });
  const kept = scored
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, max)
    .map((s) => s.work);
  if (!fill) return kept;
  const taken = new Set(kept);
  for (const work of index.works) {
    if (kept.length >= max) break;
    if (work.essential && !taken.has(work)) kept.push(work);
  }
  return kept;
}
