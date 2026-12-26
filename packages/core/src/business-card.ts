/**
 * Cartes de visite (ADR 0191, lot 39, F-379) : ligne des métiers, place du nom et modèles, les mêmes
 * sur le site et dans l'application. Une face est dessinée sur 425 × 275 unités (5 par millimètre).
 */

/** Une face de carte, en unités ; rien d'important à moins de `CARD_EDGE` du bord coupé. */
export const CARD_W = 425;
export const CARD_H = 275;
export const CARD_EDGE = 28;

/** Modèles au choix de l'artisan (F-379, ADR 0549), Relief par défaut. */
export const CARD_MODELS = ["relief", "nuit", "affiche", "plan"] as const;
export type CardModel = (typeof CARD_MODELS)[number];

export function isCardModel(value: unknown): value is CardModel {
  return typeof value === "string" && (CARD_MODELS as readonly string[]).includes(value);
}

/** Métiers qui ont leur propre objet en relief ; les autres montrent le casque de chantier. */
export const CARD_OBJECTS = [
  "carreleur",
  "climaticien",
  "couvreur",
  "electricien",
  "etancheur",
  "facadier",
  "macon",
  "menuisier",
  "paysagiste",
  "peintre",
  "plaquiste",
  "plombier",
  "serrurier",
  "terrassier",
  "casque",
] as const;
export type CardObject = (typeof CARD_OBJECTS)[number];

/** Objet de la carte pour un métier (code de la fiche). */
export function cardObject(tradeCode: string | null | undefined): CardObject {
  return (CARD_OBJECTS as readonly string[]).includes(tradeCode ?? "")
    ? (tradeCode as CardObject)
    : "casque";
}

/** Place d'une ligne de carte (85 mm) : au-delà, la ligne serait coupée. */
export const CARD_TRADES_MAX_LENGTH = 34;

/**
 * Métiers de l'entreprise sur la carte, dans l'ordre reçu (celui de la fiche), séparés par « · »
 * (« Plaquiste · Climaticien ») ; doublons et vides retirés. Trop longs pour la ligne : les premiers
 * qui tiennent, puis « +N » pour les autres. Un seul métier trop long reste entier (la carte le
 * coupe). Null sans métier.
 */
export function cardTrades(
  labels: readonly string[],
  maxLength: number = CARD_TRADES_MAX_LENGTH,
): string | null {
  const seen = new Set<string>();
  const trades: string[] = [];
  for (const label of labels) {
    const value = label.trim();
    const key = value.toLocaleLowerCase("fr");
    if (!value || seen.has(key)) continue;
    seen.add(key);
    trades.push(value);
  }
  if (trades.length === 0) return null;
  const all = trades.join(" · ");
  if (all.length <= maxLength) return all;

  const shown: string[] = [];
  for (const [index, trade] of trades.entries()) {
    const rest = trades.length - index - 1;
    const candidate = [...shown, trade].join(" · ") + (rest > 0 ? ` · +${rest}` : "");
    if (shown.length > 0 && candidate.length > maxLength) break;
    shown.push(trade);
  }
  const hidden = trades.length - shown.length;
  return hidden > 0 ? `${shown.join(" · ")} · +${hidden}` : shown.join(" · ");
}

// ------------------------------------------------------------------ Place du nom

/** Largeur des lettres d'Inter Tight gras, en millièmes de la taille ; accents ignorés. */
const GLYPHS: readonly (readonly [width: number, letters: string])[] = [
  [200, " "],
  [240, "ijl"],
  [250, "I"],
  [300, "."],
  [310, "'"],
  [320, "’,"],
  [340, "()"],
  [360, "ft/"],
  [380, "r"],
  [400, "1"],
  [430, "°"],
  [440, "-"],
  [500, "–"],
  [530, "s"],
  [540, "xzJL"],
  [550, "7ackvyF"],
  [560, "e"],
  [580, "oE"],
  [590, "hnu"],
  [600, "2bdgpq"],
  [610, "5"],
  [620, "PRS"],
  [630, "3689BZ"],
  [640, "4T&"],
  [650, "+"],
  [660, "0K"],
  [680, "X"],
  [690, "DY"],
  [700, "NU"],
  [710, "AHV"],
  [720, "C"],
  [730, "G"],
  [750, "OQ"],
  [820, "w"],
  [880, "mæM"],
  [960, "œ"],
  [990, "ŒÆ"],
  [1000, "W"],
];
const GLYPH_WIDTH = new Map(
  GLYPHS.flatMap(([width, letters]) => [...letters].map((l) => [l, width])),
);
/** Lettre inconnue de la table : une largeur moyenne. */
const OTHER_WIDTH = 640;
/** Interlettrage des grands titres de la carte (−0,03 em). */
const TRACKING = -30;

/** Largeur d'un texte en gras Inter Tight, pour une taille de 1. */
export function cardTextWidth(text: string): number {
  let total = 0;
  for (const letter of text.normalize("NFD").replace(/\p{M}/gu, "")) {
    total += (GLYPH_WIDTH.get(letter) ?? OTHER_WIDTH) + TRACKING;
  }
  return total / 1000;
}

/** Petits mots qui ne finissent pas une ligne (« Menuiserie / des Trois Vallées »). */
const LINKS = new Set("de du des d la le les l et & à au aux en sur sous pour par chez".split(" "));

export type CardNameBox = {
  /** Place disponible, en unités de la carte. */
  width: number;
  height: number;
  max: number;
  min: number;
  /** Nombre de lignes permis (2 par défaut). */
  lines?: 1 | 2 | 3;
  /** Interligne, en part de la taille. */
  leading?: number;
};
export type CardName = { size: number; lines: string[] };

/**
 * Nom sur la carte : la coupe et la taille qui le montrent le plus grand possible sans déborder. Une
 * seule ligne à taille proche ; jamais un petit mot seul en fin de ligne quand on peut l'éviter. Sous
 * la taille minimale, les lignes gardent cette taille et la carte coupe ce qui dépasse.
 */
export function fitCardName(name: string, box: CardNameBox): CardName {
  const { width, height, max, min, lines: allowed = 2, leading = 1.02 } = box;
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { size: max, lines: [] };

  let best: CardName | null = null;
  let bestScore = -1;
  for (const lines of splits(words, Math.min(allowed, words.length))) {
    const widest = Math.max(...lines.map(cardTextWidth), 0.01);
    const size = Math.min(max, width / widest, height / (lines.length * leading));
    const hanging = lines.slice(0, -1).some((line) => LINKS.has(lastWord(line)));
    // Moins de lignes à taille proche, et pas de petit mot en suspens.
    const score = size * (1 - 0.13 * (lines.length - 1)) * (hanging ? 0.8 : 1);
    if (score > bestScore) {
      bestScore = score;
      best = { size: Math.max(min, Math.floor(size * 10) / 10), lines };
    }
  }
  return best ?? { size: min, lines: [words.join(" ")] };
}

// ------------------------------------------------------------------ Modèle « Plan »

/** Hauteurs d'Inter Tight gras, en part de la taille : capitales, puis petites lettres. */
const CAP_HEIGHT = 0.727;
const X_HEIGHT = 0.546;
/** Interligne du nom tracé, et taille des métiers sur la cote. */
const PLAN_LEADING = 1.06;
const PLAN_TRADE = 12.6;

export type CardPlan = {
  size: number;
  /** Lignes du nom : pied des lettres et largeur. */
  lines: { text: string; baseline: number; width: number }[];
  /** Bord droit du tracé : la ligne la plus longue, ou les métiers si leur cote est plus large. */
  right: number;
  /** Traits de construction : haut des capitales et pied de chaque ligne. */
  rules: number[];
  /** Trait pointillé : haut des petites lettres de la dernière ligne. */
  dashed: number;
  /** Hauteur de la cote qui porte les métiers. */
  dimension: number;
};

/** Le nom tracé comme sur un plan (modèle « Plan ») : tailles, traits de construction et cote. */
export function cardPlan(name: string, trade: string | null): CardPlan {
  const width = CARD_W - 2 * CARD_EDGE;
  const box = { width, height: 78, max: 46, min: 15, lines: 2, leading: PLAN_LEADING } as const;
  const { size, lines } = fitCardName(name, box);
  const last = lines.length > 1 ? 138 : 124;
  const placed = lines.map((text, i) => ({
    text,
    baseline: last - size * PLAN_LEADING * (lines.length - 1 - i),
    width: Math.min(cardTextWidth(text) * size, width),
  }));
  // Les métiers, plus la place de leurs deux bouts de trait.
  const tradeWidth = trade ? cardTextWidth(trade) * PLAN_TRADE + 52 : 0;
  const widest = Math.max(tradeWidth, ...placed.map((line) => line.width));
  return {
    size,
    lines: placed,
    right: CARD_EDGE + Math.min(widest, width),
    rules: placed.flatMap((line) => [line.baseline - size * CAP_HEIGHT, line.baseline]),
    dashed: last - size * X_HEIGHT,
    dimension: last + 27,
  };
}

const lastWord = (line: string) => (line.split(" ").at(-1) ?? "").toLocaleLowerCase("fr");

/** Toutes les coupes d'une suite de mots en une à `max` lignes. */
function splits(words: string[], max: number): string[][] {
  const all: string[][] = [[words.join(" ")]];
  if (max < 2) return all;
  for (let i = 1; i < words.length; i++) {
    const head = words.slice(0, i).join(" ");
    for (const tail of splits(words.slice(i), max - 1)) all.push([head, ...tail]);
  }
  return all;
}
