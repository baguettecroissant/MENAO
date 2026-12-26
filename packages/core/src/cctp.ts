/**
 * Cahier des charges d'un appel d'offres (CCTP, F-391, ADR 0560) : le texte du document, page par
 * page, devient des articles ; chaque poste du DPGF retrouve le sien. Aucun modèle d'IA ici : la
 * numérotation et les mots suffisent, et le texte montré est celui de l'architecte, jamais résumé.
 * Lu tel quel par les fonctions Deno.
 */
import { workWords } from "./catalogue-search";

export type CctpArticle = {
  /** « 5.2.1 » ; null : titre sans numéro. */
  code: string | null;
  title: string;
  /** Page du fichier, à partir de 1. */
  page: number;
  /** Lot annoncé au-dessus : « LOT 05 CARRELAGE ». */
  lot: string | null;
  text: string;
};

const MAX_ARTICLES = 2000;
const MAX_TEXT = 8000;
const TITLE_MAX = 160;

const squash = (line: string) => line.replace(/\s+/g, " ").trim();

// ------------------------------------------------------------------------- lignes d'une page
export type PdfTextItem = { str: string; x: number; y: number; width: number; height: number };

/** Certains PDF codent le trait d'union comme une coupure invisible, et lient « fi » ou « fl ». */
const plain = (text: string) =>
  text
    .replace(/[\u00ad\u2010\u2011]/g, "-")
    .replace(/[\ufb00-\ufb06]/g, (tied) => tied.normalize("NFKC"));

/** Morceaux de texte d'une page de PDF remis en lignes, de haut en bas et de gauche à droite. */
export function linesFromItems(items: readonly PdfTextItem[]): string {
  const rows: { y: number; height: number; items: PdfTextItem[] }[] = [];
  const drawn = items.filter((i) => i.str.trim());
  for (const item of [...drawn].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - item.y) <= Math.max(row.height, item.height) * 0.4) {
      row.items.push(item);
    } else rows.push({ y: item.y, height: item.height, items: [item] });
  }
  return rows
    .map((row) => {
      let end: number | null = null;
      return squash(
        [...row.items]
          .sort((a, b) => a.x - b.x)
          .map((item) => {
            const gap = end === null ? 0 : item.x - end;
            end = item.x + item.width;
            return `${gap > item.height * 0.15 ? " " : ""}${plain(item.str)}`;
          })
          .join(""),
      );
    })
    .filter(Boolean)
    .join("\n");
}

// ------------------------------------------------------------------------- articles
const LOT = /^lot\s*(?:n\s*[°ºo.]?\s*)?\d{1,2}[a-z]?(?=\s|[-–—:.]|$)/i;
const NUMBERED = /^(?:art(?:icle|\.)?\s*)?(\d{1,2}(?:\.\d{1,3}){0,6})\.?\s*[-–—:)]?\s+(\p{L}.*)$/iu;
/** « III - SOLS », « B. DESCRIPTION » : en capitales seulement, pour ne pas prendre une phrase. */
const LETTERED = /^((?:[IVX]{1,5}|[A-Z])(?:\.\d{1,2})*)\s*[-–—.):]\s*(\P{Ll}{4,})$/u;
/** Ligne de sommaire : des points de conduite, puis la page. */
const SUMMARY = /(?:\.\s?){4,}\s*\d{0,3}$|…{2,}\s*\d{0,3}$/;
const WORD_TITLE = /^#{1,6}\s+(.+)$/;

const numbers = (code: string) => code.split(".").map(Number);
/** Vrai si `next` vient après `last` dans un document numéroté. */
function follows(last: string | null, next: string): boolean {
  if (last === null) return true;
  const a = numbers(last);
  const b = numbers(next);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const gap = (b[i] ?? 0) - (a[i] ?? 0);
    // Un numéro peut manquer, pas une douzaine : « 60.60 » n'est pas l'article d'après « 5.2 ».
    if (gap !== 0) return gap > 0 && gap <= 12;
  }
  return false;
}

/** Lignes qui reviennent en haut ou en bas des pages : en-têtes, pieds, numéros de page. */
function runningLines(pages: readonly string[][]): Set<string> {
  const seen = new Map<string, number>();
  for (const lines of pages) {
    const edges = new Set([...lines.slice(0, 3), ...lines.slice(-3)].map(edgeKey));
    for (const key of edges) seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const enough = Math.max(3, Math.ceil(pages.length * 0.4));
  return new Set([...seen].flatMap(([key, count]) => (count >= enough ? [key] : [])));
}
const edgeKey = (line: string) => line.toLowerCase().replace(/\d+/g, "#");

type Heading = { code: string | null; title: string };

/** Titre d'article à la suite de `last`, ou null. */
function headingOf(line: string, last: string | null): Heading | null {
  const word = WORD_TITLE.exec(line)?.[1];
  const text = word ?? line;
  const numbered = NUMBERED.exec(text);
  if (numbered?.[1] && numbered[2]) {
    const title = numbered[2];
    // « 2.50 m de hauteur », « 3 à 10 mm » : une mesure, pas un titre.
    if (word || (/^\p{Lu}/u.test(title) && follows(last, numbered[1]))) {
      return { code: numbered[1], title };
    }
    // Numérotation reprise à zéro sous un nouveau titre en capitales.
    if (/^\P{Ll}{6,}$/u.test(title) && numbered[1] === "1") return { code: "1", title };
    return null;
  }
  if (word) return { code: null, title: word };
  const lettered = LETTERED.exec(text);
  return lettered?.[1] && lettered[2] ? { code: lettered[1], title: lettered[2] } : null;
}

/** Fins de mots composés du bâtiment : « mortier-colle », « porte-fenêtre », « pare-vapeur ». */
const SECOND_PART =
  /^(?:colle|portes?|fenêtres?|plinthes?|joints?|vapeur|pluie|vent|feu|flammes?|eau|air|mur|œuvre|et|vient|dessus|dessous|ci|là)$/;

/**
 * Ajoute une ligne au texte : la phrase coupée par la mise en page est recollée. Un trait d'union en
 * fin de ligne reste entre deux mots connus (« mortier-colle ») ; ailleurs, c'est un mot coupé
 * (« accro-chage »), comme quand le mot entier s'écrit autre part dans le document.
 */
function join(text: string, line: string, written: ReadonlySet<string>): string {
  if (!text) return line;
  if (/^(?:[-–—•*▪◦·]|\d{1,2}[.)]\s|[a-z]\)\s)/.test(line)) return `${text}\n${line}`;
  const start = /(\p{L}+)-$/u.exec(text)?.[1];
  const end = /^\p{Ll}+/u.exec(line)?.[0];
  if (start && end) {
    const word = (part: string) => written.has(part.toLowerCase());
    const compound = !word(start + end) && (SECOND_PART.test(end) || word(start) || word(end));
    return compound ? text + line : text.slice(0, -1) + line;
  }
  if (/[.;:!?]$/.test(text)) return `${text}\n${line}`;
  // Phrase qui continue ; après un point de liste, seulement si la ligne ne commence pas une phrase.
  const inList = /^(?:[-–—•*▪◦·]|\d{1,2}[.)]\s)/.test(text.slice(text.lastIndexOf("\n") + 1));
  return inList && /^\p{Lu}/u.test(line) ? `${text}\n${line}` : `${text} ${line}`;
}

/**
 * Articles d'un CCTP, dans l'ordre du document. `pages` : le texte de chaque page, une ligne par
 * ligne ; un titre d'un document Word porte des `#`. Sans aucun titre reconnu, une page fait un
 * article : la recherche marche quand même.
 */
export function cctpArticles(pages: readonly string[]): CctpArticle[] {
  const lines = pages.map((p) => p.split("\n").map(squash).filter(Boolean));
  const running = pages.length >= 3 ? runningLines(lines) : new Set<string>();
  // Mots du document, sans les deux moitiés d'un mot coupé au bout d'une ligne.
  const written = new Set(
    pages
      .join("\n")
      .replace(/\p{L}+-\n\p{L}+/gu, " ")
      .toLowerCase()
      .match(/\p{L}{4,}/gu),
  );
  const found: CctpArticle[] = [];
  let lot: string | null = null;
  let last: string | null = null;
  let current: CctpArticle | null = null;

  lines.forEach((content, index) => {
    // Page de sommaire : rien n'y est lu avant la fin de la liste, pas même le nom des lots.
    const listed = content.flatMap((line, at) => (SUMMARY.test(line) ? [at] : []));
    const start = listed.length >= 3 ? (listed[listed.length - 1] ?? -1) + 1 : 0;
    for (const line of content.slice(start)) {
      if (SUMMARY.test(line)) continue;
      const bare = line.replace(/^#{1,6}\s+/, "");
      if (LOT.test(bare) && bare.length <= 120 && /^(?:LOT|Lot)/.test(bare)) {
        // Rappel du lot en haut de chaque page : rien ne change.
        if (bare !== lot) {
          lot = bare;
          last = null;
          current = null;
        }
        continue;
      }
      if (running.has(edgeKey(line))) continue;
      const heading = headingOf(line, last);
      if (heading && found.length < MAX_ARTICLES) {
        if (heading.code && /^\d/.test(heading.code)) last = heading.code;
        // Un paragraphe entier numéroté : son début fait le titre, tout reste dans le texte.
        const long = heading.title.length > TITLE_MAX;
        current = {
          code: heading.code,
          title: long ? `${heading.title.slice(0, 90).trimEnd()}…` : heading.title,
          page: index + 1,
          lot,
          text: long ? heading.title : "",
        };
        found.push(current);
      } else if (current && current.text.length < MAX_TEXT) {
        current.text = join(current.text, line, written);
      }
    }
  });
  if (found.length === 0) {
    return lines.flatMap((content, i) => {
      const text = content.reduce((all, line) => join(all, line, written), "").slice(0, MAX_TEXT);
      return text ? [{ code: null, title: "", page: i + 1, lot: null, text }] : [];
    });
  }
  // Sommaire sans points de conduite : le même article revient plus loin, avec son texte.
  const key = (a: CctpArticle) =>
    `${a.code ?? ""}|${workWords(a.title.replace(/\s\d{1,3}$/, "")).join(" ")}`;
  const filled = new Set(found.flatMap((a) => (a.text ? [key(a)] : [])));
  return found.filter((a) => a.text || !filled.has(key(a)));
}

/** Article et ses sous-articles : « 5.2 », « 5.2.1 », « 5.2.2 ». */
export function articleFamily(articles: readonly CctpArticle[], at: number): CctpArticle[] {
  const head = articles[at];
  if (!head) return [];
  if (!head.code) return [head];
  let end = at + 1;
  while (articles[end]?.lot === head.lot && articles[end]?.code?.startsWith(`${head.code}.`)) end++;
  return articles.slice(at, end);
}

// ------------------------------------------------------------------------- poste → article
export type CctpPost = {
  id: string;
  code: string | null;
  designation: string;
  lot: string | null;
};
/** `sure` : même numéro et même ouvrage ; sinon l'article le plus proche par ses mots. */
export type CctpMatch = { at: number; sure: boolean };

/** « 05.02. » et « 5.2 » : le même article. */
const codeKey = (code: string | null) =>
  (code ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .split(".")
    .filter(Boolean)
    .map((part) => part.replace(/^0+(?=\d)/, ""))
    .join(".");
const near = (a: string, b: string) =>
  a === b || (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a)));
/** « LOT 05 CARRELAGE » et « Lot n° 5 : Carrelage - Faïence » : le même lot. */
function sameLot(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const number = (lot: string) => /\d{1,2}/.exec(lot)?.[0].replace(/^0/, "");
  const [x, y] = [number(a), number(b)];
  if (x && y) return x === y;
  const words = (lot: string) => workWords(lot).filter((w) => w !== "lot" && !/^\d/.test(w));
  return words(a).some((w) => words(b).some((other) => near(w, other)));
}

/** Part des mots du poste (pesés : un mot rare compte plus) que dit l'article. */
const ENOUGH = 0.5;
/** Part au-delà de laquelle l'article cite l'ouvrage dans son texte, sous un titre plus large. */
const QUOTED = 0.85;
/** Un mot trouvé dans le texte de l'article, et non dans son titre, compte moins. */
const IN_TEXT = 0.35;

/** Articles qui contiennent un mot, dans leur titre (`true`) ou dans leur texte seulement. */
function wordFinder(articles: readonly CctpArticle[]) {
  const places = new Map<string, Map<number, boolean>>();
  const add = (words: readonly string[], at: number, inTitle: boolean) => {
    for (const word of words) {
      const found = places.get(word) ?? new Map<number, boolean>();
      if (inTitle || !found.has(at)) found.set(at, inTitle);
      places.set(word, found);
    }
  };
  const titles = articles.map((a) => new Set(workWords(a.title)));
  articles.forEach((a, at) => {
    add([...(titles[at] ?? [])], at, true);
    add(workWords(a.text.slice(0, 1200)), at, false);
  });
  const known = new Map<string, Map<number, boolean>>();
  const find = (word: string) => {
    let all = known.get(word);
    if (!all) {
      all = new Map<number, boolean>();
      for (const [other, found] of places) {
        if (!near(other, word)) continue;
        for (const [at, inTitle] of found) all.set(at, inTitle || (all.get(at) ?? false));
      }
      known.set(word, all);
    }
    return all;
  };
  return { find, titleLength: (at: number) => titles[at]?.size ?? 0 };
}

/** Article du CCTP qui décrit chaque poste ; un poste sans article ressemblant est absent. */
export function cctpForPosts(
  posts: readonly CctpPost[],
  articles: readonly CctpArticle[],
): Map<string, CctpMatch> {
  const { find, titleLength } = wordFinder(articles);
  const weight = (word: string) =>
    1 / Math.sqrt(1 + [...find(word).values()].filter(Boolean).length);
  const byCode = new Map<string, number[]>();
  articles.forEach((a, at) => {
    const code = codeKey(a.code);
    if (code) byCode.set(code, [...(byCode.get(code) ?? []), at]);
  });
  // Lots du CCTP qui répondent au lot du poste ; vide : le poste se cherche partout.
  const lots = [...new Set(articles.flatMap((a) => (a.lot ? [a.lot] : [])))];
  const lotsOf = new Map<string | null, Set<string>>();
  const same = (lot: string | null) => {
    const known = lotsOf.get(lot) ?? new Set(lots.filter((l) => sameLot(lot, l)));
    lotsOf.set(lot, known);
    return known;
  };

  const found = new Map<string, CctpMatch>();
  for (const post of posts) {
    const words = [...new Set(workWords(post.designation))];
    if (words.length === 0) continue;
    const mine = same(post.lot);
    const inLot = (at: number) => mine.has(articles[at]?.lot ?? "");
    const scores = new Map<number, { sum: number; shared: number; said: number; words: number }>();
    let total = 0;
    for (const word of words) {
      const w = weight(word);
      total += w;
      for (const [at, inTitle] of find(word)) {
        const s = scores.get(at) ?? { sum: 0, shared: 0, said: 0, words: 0 };
        s.sum += inTitle ? w : w * IN_TEXT;
        s.said += w;
        s.words++;
        if (inTitle) s.shared++;
        scores.set(at, s);
      }
    }
    const coded = (byCode.get(codeKey(post.code)) ?? []).filter((at) => scores.get(at)?.shared);
    const exact = coded.find(inLot) ?? (coded.length === 1 ? coded[0] : undefined);
    if (exact !== undefined) {
      found.set(post.id, { at: exact, sure: true });
      continue;
    }
    let best = { at: -1, score: 0 };
    for (const [at, { sum, shared, said, words: count }] of scores) {
      const title = titleLength(at);
      if (mine.size > 0 && articles[at]?.lot && !inLot(at)) continue;
      // Un seul mot en commun ne suffit que s'il est presque tout le titre : « Plinthes ».
      const named = shared > 1 || (shared === 1 && title <= 2);
      const score = named
        ? sum / total + (shared / title) * 0.3 + (inLot(at) ? 0.1 : 0)
        : count > 1 && said / total >= QUOTED
          ? ENOUGH
          : 0;
      if (score > best.score || (score === best.score && at < best.at)) best = { at, score };
    }
    if (best.score >= ENOUGH) found.set(post.id, { at: best.at, sure: false });
  }
  return found;
}

// ------------------------------------------------------------------------- à ne pas oublier
/** Articles qui cadrent le lot sans décrire d'ouvrage. */
const FRAME =
  /^(?:généralités?|prescriptions?|normes?|documents?|réceptions?|essais?|garanties?|nettoyage|objet|connaissance|localisations?|limites?|consistance|qualité|spécifications?|dispositions?|présentation|description|étendue|contrôles?|responsabilités?|études?|installations? de chantier|provenance|rappels?|obligations?|sécurité|hygiène|coordination|échantillons?|mode de)(?!\p{L})/iu;
const WORK =
  /(?<!\p{L})(?:fournitures?|pose|dépose|réalisation|exécution|application|mise en (?:œuvre|oeuvre|place)|création|remplacement)(?!\p{L})/iu;

/**
 * Ouvrages décrits au cahier des charges qu'aucun poste du DPGF ne reprend, dans les lots de
 * l'artisan seulement : au forfait, ils lui sont dus quand même. À vérifier, jamais affirmé.
 */
export function cctpWithoutPost(
  articles: readonly CctpArticle[],
  matches: ReadonlyMap<string, CctpMatch>,
): number[] {
  const position = new Map(articles.map((a, at) => [a, at]));
  const taken = new Set<number>();
  const lots = new Set<string | null>();
  for (const { at } of matches.values()) {
    lots.add(articles[at]?.lot ?? null);
    for (const a of articleFamily(articles, at)) taken.add(position.get(a) ?? at);
  }
  const out: number[] = [];
  articles.forEach((article, at) => {
    if (taken.has(at) || !article.code || !lots.has(article.lot) || FRAME.test(article.title)) {
      return;
    }
    const family = articleFamily(articles, at).map((a) => position.get(a) ?? at);
    // Un titre de chapitre, ou un ouvrage dont une partie a déjà son poste.
    if (family.some((i) => taken.has(i))) return;
    if (!WORK.test(article.text)) return;
    out.push(at);
    for (const i of family) taken.add(i);
  });
  return out;
}

export type CctpReminder = { kind: "compris" | "exclu" | "impose"; text: string };
/** Mot entier : `\b` ne connaît pas les lettres accentuées. */
const phrase = (words: string) => new RegExp(`(?<!\\p{L})(?:${words})(?!\\p{L})`, "iu");
const EXCLUDED = phrase(
  "non[ -]compris(?:es?)?|hors (?:lot|marché)|à l['’]exclusion (?:du|des|de)|à la charge (?:du|des|de)|exclu(?:es|e|s)?|par (?:le|un) autre lot",
);
const INCLUDED = phrase("(?:y[ -])?compris(?:es?)?|inclus(?:es?)?|sans (?:plus-value|supplément)");
/** « à la charge de l'entreprise », « du présent lot » : pour l'artisan, à compter dans son prix. */
const OURS = phrase(
  "(?:à la charge|aux frais) (?:du|des|de la|de l['’]|de) ?(?:présente? (?:lot|marché|entreprise)|entreprises?|entrepreneurs?|titulaires?|adjudicataires?|soumissionnaires?)",
);
const IMPOSED = phrase("ou (?:techniquement )?(?:équivalent|similaire)(?:es|e|s)?|de marque");
const REMINDERS = 6;
const sentencesOf = (text: string) =>
  text
    // « Teintes : » en fin de ligne annonce la suite ; une liste à puces, elle, reste découpée.
    .replace(/:[ \t]*\n\s*(?![-–—•*▪◦·]|\d{1,2}[.)]|\s)/g, ": ")
    .split(/\n|(?<=[.;!?])\s+(?=\p{Lu})/u)
    .map((s) => s.replace(/^(?:[-–—•*▪◦·]|\d{1,2}[.)])\s*/, "").trim())
    .filter((s) => s.length >= 8);
/** Ce qu'une entreprise doit justifier : classement, performance, format, échantillon, garantie. */
const TO_PROVE = phrase(
  "class(?:e|ement)|épaisseurs?|résistances?|performances?|format|dimensions?|coloris|teintes?|certifi(?:cat|cats|é|ée|és|ées)|label(?:s|lisé|lisée)?|garanties?|échantillons?|fiches? techniques?|avis techniques?|procès-verb(?:al|aux)|UPEC|norme(?:s)?",
);
const ASKS = 3;

/**
 * Phrases auxquelles l'entreprise répond dans son mémoire technique (F-401) : marque ou modèle
 * demandé d'abord, puis performance, format, échantillon. Recopiées, jamais reformulées.
 */
export function cctpAsks(text: string): string[] {
  const named = (s: string) => IMPOSED.test(s) || /\btype \p{Lu}/u.test(s);
  const all = sentencesOf(text).filter((s) => !s.endsWith(":") && (named(s) || TO_PROVE.test(s)));
  return [...all.filter(named), ...all.filter((s) => !named(s))]
    .slice(0, ASKS)
    .map((s) => s.slice(0, 300));
}

/**
 * Phrases de l'article qui changent le prix : ce qui est compris, ce qui ne l'est pas, la marque ou
 * le modèle demandé. Recopiées, jamais reformulées.
 */
export function cctpReminders(text: string): CctpReminder[] {
  return sentencesOf(text)
    .flatMap((sentence): CctpReminder[] => {
      const kind = OURS.test(sentence)
        ? "compris"
        : EXCLUDED.test(sentence)
          ? "exclu"
          : INCLUDED.test(sentence)
            ? "compris"
            : IMPOSED.test(sentence) || /\btype \p{Lu}/u.test(sentence)
              ? "impose"
              : null;
      return kind ? [{ kind, text: sentence.slice(0, 400) }] : [];
    })
    .slice(0, REMINDERS);
}

// ------------------------------------------------------------------------- recherche
/** Articles qui parlent de `query`, un numéro d'article ou des mots ; les plus proches d'abord. */
export function searchCctp(
  articles: readonly CctpArticle[],
  query: string,
  max: number,
): CctpArticle[] {
  const code = codeKey(/^\s*(?:art(?:icle|\.)?\s*)?([\dA-Z][\w.]*)\s*$/i.exec(query)?.[1] ?? null);
  const exact = code ? articles.filter((a) => codeKey(a.code) === code) : [];
  if (exact.length > 0) return exact.slice(0, max);
  const words = [...new Set(workWords(query))];
  if (words.length === 0) return [];
  const scored = articles.map((article, at) => {
    const title = workWords(article.title);
    const lot = workWords(article.lot ?? "");
    const text = workWords(article.text);
    const score = words.reduce(
      (sum, word) =>
        sum +
        (title.some((w) => near(w, word))
          ? 3
          : text.some((w) => near(w, word))
            ? 2
            : lot.some((w) => near(w, word))
              ? 0.5
              : 0),
      0,
    );
    return { article, at, score };
  });
  const top = Math.max(...scored.map((s) => s.score), 0);
  return scored
    .filter((s) => s.score >= Math.max(1, top * 0.4))
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, max)
    .map((s) => s.article);
}
