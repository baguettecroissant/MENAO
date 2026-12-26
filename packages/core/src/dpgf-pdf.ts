import {
  type DpgfCell,
  type DpgfRow,
  type DpgfWarning,
  dpgfRole,
  dpgfUnit,
  isDpgfSummary,
  parseDpgfGrid,
} from "./dpgf";
import type { PdfTextItem } from "./cctp";

/**
 * DPGF en PDF lu comme un tableau (F-393, ADR 0562) : la position des mots et les traits de la page
 * rendent les colonnes et les lignes, lues ensuite comme une feuille Excel. Aucun modèle de langage,
 * donc aucune limite de longueur ; un tableau qui ne se découpe pas sûrement rend null, et le
 * document part alors au modèle comme avant.
 */

/** Trait droit d'une page, en points : horizontal si `y0 === y1`. */
export type PdfRule = { x0: number; y0: number; x1: number; y1: number };
export type PdfTablePage = { items: readonly PdfTextItem[]; rules: readonly PdfRule[] };

/**
 * Traits droits d'un tracé de pdf.js : suite de codes (0 aller à, 1 ligne, 2 et 3 courbes, 4 fermer)
 * et de coordonnées, placée par la matrice `m`. Un rectangle rempli rend ses quatre bords.
 */
export function rulesOfPath(
  data: ArrayLike<number>,
  m: readonly [number, number, number, number, number, number],
): PdfRule[] {
  const rules: PdfRule[] = [];
  let start: [number, number] | null = null;
  let at: [number, number] | null = null;
  const place = (i: number): [number, number] => {
    const x = nth(data, i);
    const y = nth(data, i + 1);
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  };
  const draw = (to: [number, number]) => {
    if (at) {
      const wide = Math.abs(to[0] - at[0]);
      const tall = Math.abs(to[1] - at[1]);
      if ((wide < 0.8 && tall > 4) || (tall < 0.8 && wide > 4)) {
        rules.push({
          x0: Math.min(at[0], to[0]),
          y0: Math.min(at[1], to[1]),
          x1: Math.max(at[0], to[0]),
          y1: Math.max(at[1], to[1]),
        });
      }
    }
    at = to;
  };
  for (let i = 0; i < data.length;) {
    const op = data[i];
    if (op === 0) {
      start = at = place(i + 1);
      i += 3;
    } else if (op === 1) {
      draw(place(i + 1));
      i += 3;
    } else if (op === 2 || op === 3) {
      const size = op === 2 ? 6 : 4;
      at = place(i + size - 1);
      i += size + 1;
    } else if (op === 4) {
      if (start) draw(start);
      i += 1;
    } else break;
  }
  return rules;
}

const ROLES = ["code", "designation", "unit", "quantity", "unitPrice", "total"] as const;
type Role = (typeof ROLES)[number];
/** Titre écrit dans la grille pour chaque colonne : ceux que `parseDpgfGrid` reconnaît. */
const LABELS: Record<Role, string> = {
  code: "N°",
  designation: "Désignation",
  unit: "Unité",
  quantity: "Quantité",
  unitPrice: "PU",
  total: "Total",
};

type Piece = { text: string; x0: number; x1: number; y: number; height: number };
/** Ligne de texte de la page : `y` de sa base, compté vers le haut. */
type Line = { page: number; y: number; height: number; pieces: Piece[] };
/** Colonne du tableau ; `null` : une colonne que MENAO ne lit pas (« Localisation »…). */
type Column = { role: Role | null; x0: number; x1: number };
type Header = { from: number; to: number; columns: Column[] };
/** Ligne de texte rangée dans les colonnes ; `size` : hauteur des lettres de la désignation. */
type Cells = { line: Line; text: Partial<Record<Role, string>>; size: number };

/** Élément qui existe forcément ; sinon la lecture s'arrête, et le PDF part au modèle. */
function nth<T>(list: ArrayLike<T>, index: number): T {
  const item = list[index];
  if (item === undefined) throw new RangeError("Tableau du DPGF incomplet.");
  return item;
}

const plain = (text: string) =>
  text
    .replace(/[\u00ad\u2010\u2011]/g, "-")
    .replace(/[\ufb00-\ufb06]/g, (tied) => tied.normalize("NFKC"))
    .replace(/\s+/g, " ");

const key = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Mots d'une page en lignes, de haut en bas ; les mots collés forment un seul morceau. */
function linesOf(page: PdfTablePage, index: number): Line[] {
  const lines: Line[] = [];
  const drawn = page.items.filter((i) => i.str.trim() && i.height > 0);
  for (const item of [...drawn].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = lines[lines.length - 1];
    const piece = {
      text: plain(item.str),
      x0: item.x,
      x1: item.x + item.width,
      y: item.y,
      height: item.height,
    };
    if (last && Math.abs(last.y - item.y) <= Math.max(last.height, item.height) * 0.3) {
      last.pieces.push(piece);
      last.height = Math.max(last.height, item.height);
    } else lines.push({ page: index, y: item.y, height: item.height, pieces: [piece] });
  }
  for (const line of lines) {
    const joined: Piece[] = [];
    for (const piece of line.pieces.sort((a, b) => a.x0 - b.x0)) {
      const before = joined[joined.length - 1];
      const gap = before ? piece.x0 - before.x1 : Infinity;
      if (before && gap < line.height * 0.45) {
        // Deux titres de colonnes trop larges se chevauchent : ce sont deux mots.
        const apart = gap > line.height * 0.12 || gap < line.height * -0.2;
        before.text += `${apart ? " " : ""}${piece.text}`;
        before.x1 = Math.max(before.x1, piece.x1);
      } else joined.push({ ...piece });
    }
    line.pieces = joined;
  }
  return lines;
}

const textOf = (line: Line) =>
  line.pieces
    .map((p) => p.text.trim())
    .filter(Boolean)
    .join(" ");

/** « Quantités U » écrits l'un contre l'autre : deux colonnes. */
function splitTitle(cell: Piece): Piece[] {
  const words = cell.text.trim().split(" ");
  if (words.length < 2) return [cell];
  const unit = (word: string) => dpgfRole(word) === "unit";
  const at = unit(nth(words, 0)) ? 1 : unit(nth(words, words.length - 1)) ? words.length - 1 : 0;
  const parts = [words.slice(0, at).join(" "), words.slice(at).join(" ")];
  const roles = parts.map((p) => dpgfRole(p));
  // « Prix unité » reste un prix.
  if (at === 0 || !roles[0] || !roles[1] || roles[0] === roles[1]) return [cell];
  if (roles[1] === "unit" && roles[0] !== "quantity" && roles[0] !== "designation") return [cell];
  const middle =
    cell.x0 + ((cell.x1 - cell.x0) * (nth(parts, 0).length + 0.5)) / (cell.text.trim().length || 1);
  return [
    { ...cell, text: nth(parts, 0), x1: middle - 0.5 },
    { ...cell, text: nth(parts, 1), x0: middle + 0.5 },
  ];
}

/** Titre de colonne le plus long ; au-delà, c'est un texte du document. */
const MAX_TITLE = 60;

/** Titres de colonnes lus sur `size` lignes de texte à partir de `from`. */
function headerColumns(lines: readonly Line[], from: number, size: number): Column[] {
  const part = lines.slice(from, from + size);
  const first = part[0];
  const last = part[part.length - 1];
  if (!first || !last || part.length < size || first.y - last.y > first.height * 5) return [];
  // Un titre sur deux lignes (« Prix unitaire / HT ») : les morceaux l'un sous l'autre.
  const cells: (Piece & { first: string })[] = [];
  for (const piece of part.flatMap((l) => l.pieces)) {
    const under = cells.find((c) => piece.x0 < c.x1 - 1 && piece.x1 > c.x0 + 1);
    if (under) {
      under.text += ` ${piece.text}`;
      under.x0 = Math.min(under.x0, piece.x0);
      under.x1 = Math.max(under.x1, piece.x1);
    } else cells.push({ ...piece, first: piece.text });
  }
  // Un long titre se reconnaît à sa première ligne.
  const title = (cell: Piece & { first: string }) =>
    cell.text.trim().length > MAX_TITLE ? { ...cell, text: cell.first } : cell;
  const columns: Column[] = [];
  for (const cell of cells
    .sort((a, b) => a.x0 - b.x0)
    .map(title)
    .flatMap(splitTitle)) {
    const found = cell.text.trim().length <= MAX_TITLE ? dpgfRole(cell.text) : null;
    // « Quantité / 12,50 » : le premier poste sous son titre, pas un titre sur deux lignes.
    const role = size > 1 && found !== "designation" && /\d/.test(cell.text) ? null : found;
    const fresh = role !== null && !columns.some((c) => c.role === role);
    columns.push({ role: fresh ? role : null, x0: cell.x0, x1: cell.x1 });
  }
  return columns.some((c) => c.role === "designation") && known(columns) >= 3 ? columns : [];
}

/** Nombre de colonnes que MENAO sait lire. */
const known = (columns: readonly Column[]) => columns.filter((c) => c.role !== null).length;

/** En-tête de tableau, sur une à trois lignes de texte à partir de `from`. */
function headerAt(lines: readonly Line[], from: number): Header | null {
  let best: Header | null = null;
  for (let size = 1; size <= 3; size++) {
    const columns = headerColumns(lines, from, size);
    if (known(columns) <= known(best?.columns ?? [])) continue;
    // La première ligne n'apporte rien (titre du lot au-dessus du tableau) : l'en-tête est plus bas.
    if (size > 1 && known(headerColumns(lines, from + 1, size - 1)) >= known(columns)) continue;
    best = { from, to: from + size - 1, columns };
  }
  return best;
}

const TITLE_REST =
  /^(?:(?:des?|du|d|la|le|les|l|ouvrages?|travaux|prestations?|oeuvres?|unitaires?|total|totale|totaux|globale?|hors|taxes?|h|t|ht|ttc|en|euros?|eur|estimee?s?|indicative?s?|moe|entreprise) ?)+$/;

/**
 * Dernière ligne de l'en-tête : un titre peut passer à la ligne quand les autres tiennent sur une
 * (« Désignation / des ouvrages »). La suite est faite de mots de titre, ou reste au-dessus du trait
 * qui ferme la case, sous ses colonnes.
 */
function headerEnd(lines: readonly Line[], header: Header, rules: readonly PdfRule[]): number {
  const { x0, x1 } = nth(
    header.columns.filter((c) => c.role === "designation"),
    0,
  );
  const closings = rules
    .filter(
      (r) => Math.abs(r.y1 - r.y0) < 1 && Math.min(r.x0, r.x1) < x1 && Math.max(r.x0, r.x1) > x0,
    )
    .map((r) => (r.y0 + r.y1) / 2);
  let end = header.to;
  for (let i = header.to + 1; i <= header.to + 2; i++) {
    const [line, above] = [lines[i], nth(lines, i - 1)];
    if (!line || above.y - line.y > above.height * 2) break;
    const under = line.pieces.every((p) =>
      header.columns.some((c) => p.x0 < c.x1 + 2 && p.x1 > c.x0 - 2),
    );
    const top = nth(lines, header.from).y + above.height * 0.7;
    const boxed =
      closings.some((y) => y > top && y < top + above.height * 6) &&
      !closings.some((y) => y > line.y + 1 && y < top) &&
      closings.some((y) => y < line.y && y > line.y - line.height * 2);
    if (!under || !(TITLE_REST.test(key(textOf(line))) || boxed)) break;
    end = i;
  }
  return end;
}

/**
 * Limites entre les colonnes : le trait vertical du tableau quand il y en a un entre deux titres,
 * sinon la bande la plus vide de texte.
 */
function bordersOf(columns: readonly Column[], body: readonly Line[], rules: readonly PdfRule[]) {
  const pieces = body.flatMap((l) => l.pieces);
  const vertical = rules.filter((r) => Math.abs(r.x1 - r.x0) < 1 && Math.abs(r.y1 - r.y0) > 6);
  return columns.slice(1).map((column, i) => {
    const before = nth(columns, i);
    // Un nombre peut dépasser son titre à gauche, une désignation dépasse toujours le sien à droite.
    const low = (before.x0 + before.x1) / 2;
    const high = (column.x0 + column.x1) / 2;
    const lengths = new Map<number, number>();
    for (const r of vertical) {
      if (r.x0 <= low || r.x0 >= high) continue;
      const x = Math.round(r.x0);
      lengths.set(x, (lengths.get(x) ?? 0) + Math.abs(r.y1 - r.y0));
    }
    const crossed = (x: number) => pieces.filter((p) => p.x0 < x - 0.5 && p.x1 > x + 0.5).length;
    const drawn = [...lengths].sort((a, b) => b[1] - a[1])[0]?.[0];
    let border = high;
    let least = Infinity;
    let run = 0;
    let start = low;
    let longest = 0;
    for (let x = low; x <= high; x += 1) {
      const n = crossed(x);
      if (n < least) {
        least = n;
        longest = 0;
        run = 0;
      }
      if (n !== least) {
        run = 0;
        continue;
      }
      if (run === 0) start = x;
      run += 1;
      if (run > longest) {
        longest = run;
        border = start + run / 2;
      }
    }
    return drawn !== undefined && crossed(drawn) <= least ? drawn : border;
  });
}

function cellsOf(line: Line, columns: readonly Column[], borders: readonly number[]): Cells {
  const text: Partial<Record<Role, string>> = {};
  let size = 0;
  for (const piece of line.pieces) {
    // Un titre de lot traverse le tableau : il appartient à la colonne où il commence.
    const at = borders.filter((x) => piece.x0 + 1 >= x).length;
    const { role } = nth(columns, at);
    if (role === "designation") size = Math.max(size, piece.height);
    if (role) text[role] = [text[role], piece.text.trim()].filter(Boolean).join(" ");
  }
  return { line, text, size: size || line.height };
}

/** Ligne qui porte une unité ou une quantité : un poste à chiffrer. */
const valued = (c: Cells) => Boolean(c.text.unit || c.text.quantity);
const startsLow = (text: string | undefined) =>
  /^(?:[a-zà-ÿ(]|[-–•]\s*[a-zà-ÿ]|et\b|ou\b)/.test((text ?? "").trim());
const isTitle = (text: string) => /^(?:lot|chapitre|tranche|phase|titre)\b/.test(key(text));

/** Numéro de page : « Page 3 / 12 », « 3/12 ». */
const isFolio = (text: string) =>
  (/\bpage \d+\b/.test(key(text)) && text.length < 120) ||
  /^\W*\d{1,3}\s*(?:\/|sur|de)\s*\d{1,3}\W*$/.test(text.trim());
/** Précision sous un poste : elle le décrit, sans être un titre. */
const isNote = (text: string) =>
  /^(?:localisation|localisations|nota|nb|remarque|compris|y compris|comprenant|suivant|selon|voir|concerne|marque|teinte|dimensions)\b/.test(
    key(text),
  );
/** Tout en capitales, comme un titre. */
const isUpper = (text: string) => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);

/** « 5.2 Carrelage » : numéro écrit avec la désignation, sans colonne à lui. */
const NUMBERED = /^((?:[A-Z]\.?)?\d{1,3}(?:[.-]\d{1,3}){0,6})[.)]?\s+(?=\p{L})/u;
/** Même chose avec un point au moins : « 5.2 Carrelage », pas « 120 cm ». */
const SECTION = /^(?:[A-Z]\.)?\d{1,3}(?:\.\d{1,3})+[.)]?\s+\p{L}/u;
/** Phrase en suspens : la ligne suivante la continue forcément. */
const isOpen = (text: string) =>
  /[,(/+–-]$/.test(text.trim()) ||
  /\b(?:a|au|aux|avec|compris|d|dans|de|des|du|en|et|la|le|les|ou|par|pour|sans|sous|sur|un|une|y)$/.test(
    key(text),
  );

type Align = "haut" | "milieu" | "bas";
/** `sure` : rang entouré par les traits du tableau, dont le découpage ne fait pas de doute. */
type Block = { lines: Cells[]; sure?: boolean };
/** Lignes entre deux séparations ; `ruled` : traits du tableau ou blancs nets, donc un même rang. */
type Zone = { lines: Cells[]; ruled: boolean; drawn: boolean };
/** Vrai si la ligne `next` continue `line` : son premier mot n'y tenait plus. */
type Wraps = (line: Cells, next: Cells) => boolean;

/** Retour à la ligne dans la colonne des désignations, dont le texte ne dépasse pas `edge`. */
function wrapsAt(edge: number, left: number): Wraps {
  const own = (c: Cells) => c.line.pieces.filter((p) => p.x0 + 1 >= left && p.x0 < edge);
  return (line, next) => {
    const last = own(line).pop();
    const first = own(next)[0];
    if (!last || !first || SECTION.test(first.text.trim())) return false;
    if (isOpen(last.text)) return true;
    const word = first.text.trim().split(" ")[0] ?? "";
    const width = (first.x1 - first.x0) / Math.max(1, first.text.trim().length);
    // Marge d'une lettre : la largeur du mot est estimée, et `edge` peut être un peu court.
    return last.x1 + (word.length + 0.6) * width > edge - first.height * 0.8;
  };
}

/** Lignes qui nomment l'ouvrage : une précision ou un texte plus petit, dessous, le décrit. */
function naming(block: Block): Cells[] {
  const all = block.lines.filter((c) => c.text.designation);
  // Une précision sur le poste d'avant, restée en tête du rang.
  const noted = isNote(all[0]?.text.designation ?? "") && !startsLow(all[0]?.text.designation);
  const begin = noted
    ? all.findIndex((c) => !isNote(c.text.designation ?? "") && !startsLow(c.text.designation))
    : 0;
  const lines = begin > 0 ? all.slice(begin) : all;
  const height = lines[0]?.size ?? 0;
  const end = lines.findIndex(
    (c, i) =>
      i > 0 &&
      (c.size < height * 0.92 ||
        (isNote(c.text.designation ?? "") && !startsLow(c.text.designation))),
  );
  return end === -1 ? lines : lines.slice(0, end);
}

/** Cellules d'un même rang réunies, dans l'ordre de lecture. */
function merged(block: Block): Partial<Record<Role, string>> {
  const out: Partial<Record<Role, string>> = {};
  for (const role of ROLES) {
    const text = (role === "designation" ? naming(block) : block.lines)
      .map((c) => c.text[role])
      .filter(Boolean)
      .join(" ")
      .replace(/(\p{L})- (?=\p{Ll})/gu, "$1-")
      .trim();
    if (text) out[role] = text;
  }
  return out;
}

/**
 * Lignes de texte d'une même zone (entre deux traits, ou entre deux blancs) réunies en rangs, selon
 * la hauteur où le tableau pose ses quantités dans une case de plusieurs lignes.
 */
function blocksOf(
  { lines: zone, ruled, drawn }: Zone,
  align: Align,
  coded: boolean,
  wraps: Wraps,
): Block[] {
  const values = zone.flatMap((c, i) => (valued(c) ? [i] : []));
  const owner = zone.map<number | null>((c, i) => (valued(c) ? i : null));
  const loose = (i: number) => {
    const c = zone[i];
    return (
      c !== undefined &&
      owner[i] === null &&
      // Un numéro à lui ouvre un titre, ou le rang dont les quantités sont plus bas.
      !(coded && c.text.code) &&
      !isTitle(c.text.designation ?? "")
    );
  };
  const named = zone.filter((c) => c.text.designation);
  const whole = named.every((c, i) => {
    const over = named[i - 1];
    const text = c.text.designation ?? "";
    return !over || startsLow(text) || isNote(text) || wraps(over, c);
  });
  if (
    ruled &&
    values.length === 1 &&
    (whole || drawn) &&
    zone.every((_, i) => i === values[0] || loose(i))
  ) {
    return [{ lines: [...zone], sure: drawn }];
  }
  for (const v of values) {
    const above: number[] = [];
    const below: number[] = [];
    // En haut et en bas de case, la suite se reconnaît au mot qui ne tenait plus sur la ligne ; au
    // milieu, la ligne des quantités n'a pas toujours de texte.
    const own = Boolean(nth(zone, v).text.designation);
    for (let i = v - 1; loose(i); i--) {
      const under = i === v - 1 && !own ? null : nth(zone, i + 1);
      if (under && !wraps(nth(zone, i), under) && !isNote(under.text.designation ?? "")) break;
      above.push(i);
    }
    for (let i = v + 1; loose(i); i++) {
      const over = i === v + 1 && !own ? null : nth(zone, i - 1);
      if (over && !wraps(over, nth(zone, i)) && !isNote(nth(zone, i).text.designation ?? "")) break;
      below.push(i);
    }
    if (align === "haut") for (const i of below) owner[i] = v;
    if (align === "bas") {
      for (const i of above) owner[i] = v;
      // Le numéro, resté en haut de la case.
      const top = (above[above.length - 1] ?? v) - 1;
      if (coded && !nth(zone, v).text.code && zone[top]?.text.code && owner[top] === null) {
        owner[top] = v;
      }
    }
    if (align === "milieu") {
      const half = Math.min(above.length, below.length);
      for (const i of [...above.slice(0, half), ...below.slice(0, half)]) owner[i] = v;
    }
  }
  const blocks: Block[] = [];
  let current: number | null | undefined;
  zone.forEach((c, i) => {
    const own = owner[i] ?? null;
    const last = blocks[blocks.length - 1];
    const before = last?.lines[last.lines.length - 1];
    // Un texte sur deux lignes : la suite n'a pas de numéro, ne tenait plus au-dessus, et continue la
    // phrase ou le titre en capitales.
    const goesOn =
      own === null
        ? !c.text.code &&
          before !== undefined &&
          wraps(before, c) &&
          (startsLow(c.text.designation) ||
            (isUpper(before.text.designation ?? "") && isUpper(c.text.designation ?? "")))
        : own === current;
    if (last && goesOn && own === current) last.lines.push(c);
    else blocks.push({ lines: [c] });
    current = own;
  });
  return blocks;
}

/**
 * Ce qui cloche dans un découpage : un poste sans libellé, une phrase coupée entre deux rangs, deux
 * textes réunis alors que rien ne les faisait passer à la ligne. `low` : les désignations de ce
 * document commencent par une minuscule, qui ne dit alors plus rien.
 */
function faults(blocks: readonly Block[], wraps: Wraps, low: boolean): number {
  let n = 0;
  let over: Cells | undefined;
  let alone = false;
  for (const block of blocks) {
    const cells = merged(block);
    const value = Boolean(cells.unit || cells.quantity);
    const named = naming(block);
    const first = named[0];
    if (value && !cells.designation) n += 2;
    // « Localisation : … » porte la quantité d'un ouvrage nommé juste au-dessus, resté tout seul.
    else if (value && alone && isNote(cells.designation ?? "")) n += 1;
    else if (first && !isNote(cells.designation ?? "")) {
      const small = over !== undefined && first.size < over.size * 0.92;
      const open = over !== undefined && isOpen(over.text.designation ?? "");
      const cut = over !== undefined && !small && (!cells.code || open) && wraps(over, first);
      // La suite d'une précision, ou un document écrit en minuscules : rien d'anormal.
      const aside = !value && over !== undefined && isNote(over.text.designation ?? "");
      if (aside) {
        alone = false;
        continue;
      }
      if (startsLow(cells.designation))
        n += cut ? (low && !open ? 0.15 : 1) : value && !low ? 0.5 : 0;
      else if (cut) n += 0.15;
    }
    named.slice(1).forEach((c, i) => {
      if (!block.sure && !wraps(nth(named, i), c)) n += 0.4;
    });
    over = block.lines.filter((c) => c.text.designation).pop() ?? over;
    alone = !value && !cells.code && !isTitle(cells.designation ?? "");
  }
  return n;
}

/** Rang coupé par un changement de page : la suite de sa désignation ouvre la page suivante. */
function acrossPages(blocks: readonly Block[], wraps: Wraps): Block[] {
  const out: Block[] = [];
  for (const block of blocks) {
    const last = out[out.length - 1];
    const before = last?.lines.filter((c) => c.text.designation).pop();
    const first = nth(block.lines, 0);
    if (
      last &&
      before &&
      before.line.page < first.line.page &&
      !block.lines.some((c) => valued(c) || c.text.code) &&
      startsLow(first.text.designation) &&
      wraps(before, first)
    ) {
      last.lines.push(...block.lines);
    } else out.push({ ...block, lines: [...block.lines] });
  }
  return out;
}

/** Texte qui décrit le poste au-dessus de lui (« compris fourniture… »), sans numéro ni quantité. */
const describes = (block: Block, before: Block | undefined) =>
  before?.lines.some(valued) === true &&
  !block.lines.some((c) => valued(c) || c.text.code) &&
  (startsLow(nth(block.lines, 0).text.designation) ||
    isNote(nth(block.lines, 0).text.designation ?? "") ||
    nth(block.lines, 0).size < nth(before.lines, 0).size * 0.92);

const ruledAt = (x: number, rules: readonly PdfRule[]) =>
  rules.some((r) => Math.abs(r.x0 - x) < 1 && Math.abs(r.x1 - x) < 1);

/**
 * Rangs d'un tableau dont les numéros sont écrits avec les désignations (« 5.2 Carrelage ») : chaque
 * numéro ouvre un rang, où que soient les quantités. Une ligne sans numéro continue le texte
 * au-dessus d'elle, sauf un titre de lot, ou un texte qui suit une ligne laissée courte (`short`).
 * Null si des quantités sont écrites sans numéro.
 */
function numberedBlocks(cells: readonly Cells[], short: (line: Cells) => boolean): Block[] | null {
  const opens = (c: Cells) => SECTION.test(c.text.designation ?? "");
  if (cells.some((c) => c.text.code) || cells.filter(opens).length < 3) return null;
  const blocks: Block[] = [];
  for (const c of cells) {
    const block = blocks[blocks.length - 1];
    const over = block?.lines[block.lines.length - 1];
    const text = c.text.designation ?? "";
    const goesOn =
      block !== undefined &&
      over !== undefined &&
      opens(nth(block.lines, 0)) &&
      !opens(c) &&
      !isTitle(text) &&
      (valued(c)
        ? !block.lines.some(valued)
        : !text || startsLow(text) || isNote(text) || !short(over));
    // Un titre de lot en capitales, trop long pour une ligne.
    const titled =
      over !== undefined &&
      !valued(over) &&
      !valued(c) &&
      !/^lot\b/.test(key(text)) &&
      isUpper(over.text.designation ?? "") &&
      isUpper(text) &&
      !short(over);
    if (block && (goesOn || titled)) block.lines.push(c);
    else blocks.push({ lines: [c], sure: true });
  }
  return blocks.every((b) => !b.lines.some(valued) || opens(nth(b.lines, 0))) ? blocks : null;
}

/** Zones d'une page : un trait horizontal sous la désignation sépare toujours deux rangs. */
function zonesOf(
  cells: readonly Cells[],
  rules: readonly PdfRule[],
  from: number,
  to: number,
): Zone[] {
  const middle = (from + to) / 2;
  const cuts = rules.filter(
    (r) =>
      Math.abs(r.y1 - r.y0) < 1 && Math.min(r.x0, r.x1) < middle && Math.max(r.x0, r.x1) > middle,
  );
  // Un blanc plus grand que l'interligne du texte sépare aussi deux rangs, sauf dans un tableau dont
  // chaque rang a son trait.
  const drawnRows = new Set(cuts.map((r) => Math.round(r.y0 / 3))).size;
  const gridded = drawnRows > cells.filter(valued).length * 0.8;
  const named = cells.filter((c) => c.text.designation);
  const gaps = named.slice(1).map((c, i) => {
    const over = nth(named, i);
    // Compté en hauteurs de lettres : un texte plus petit a un interligne plus petit.
    return { over, under: c, size: ((over.line.y - c.line.y) * 2) / (over.size + c.size) };
  });
  const usual = gaps
    .filter((g) => Math.abs(g.over.size - g.under.size) < 0.5)
    .map((g) => g.size)
    .sort((a, b) => a - b);
  const pitch = usual[Math.floor(usual.length / 10)] ?? Infinity;
  // Interligne du texte bien reconnu : les blancs valent des traits.
  const spaced = !gridded && pitch < 1.45;
  const blanks = gaps
    .filter((g) => !gridded && g.size > pitch * 1.1)
    .map((g) => (g.over.line.y + g.under.line.y) / 2 + g.under.size * 0.3);
  const zones: Zone[] = [];
  cells.forEach((c, i) => {
    const before = cells[i - 1];
    const parts = (y: number, low: number) =>
      before !== undefined && y < before.line.y - 0.5 && y > c.line.y + low;
    const drawn = !before || cuts.some((r) => parts(r.y0, c.line.height * 0.35));
    const blank = !drawn && blanks.some((y) => parts(y, 0));
    const last = zones[zones.length - 1];
    if (last && blank) last.drawn = false;
    if (last && !drawn && !blank) last.lines.push(c);
    else
      zones.push({
        lines: [c],
        ruled: (drawn && cuts.length > 0) || spaced,
        drawn: drawn && cuts.length > 0,
      });
  });
  return zones;
}

const NO_QUANTITY = /^(?:pm|p m|pour memoire|sans objet|so|neant|inclus|compris|nc|option|)$/;

export type PdfDpgf = { rows: DpgfRow[]; warnings: DpgfWarning[] };

/**
 * DPGF lu dans les pages d'un PDF ; null si le tableau n'est pas sûr (pas d'en-tête, colonnes qui se
 * mélangent, texte sans lettres d'un document scanné).
 */
export function readDpgfPages(pages: readonly PdfTablePage[]): PdfDpgf | null {
  const perPage = pages.map(linesOf);
  // En-têtes et pieds de page : le même texte à la même hauteur sur la moitié des pages.
  const seen = new Map<string, Set<number>>();
  const mark = (line: Line) => {
    const text = key(textOf(line));
    // Le numéro de page change d'une page à l'autre ; « LOT 03 » et « LOT 05 » sont deux lots.
    return `${Math.round(line.y / 4)}|${/^lot\b/.test(text) ? text : text.replace(/\d+/g, "#")}`;
  };
  for (const line of perPage.flat()) {
    const at = seen.get(mark(line)) ?? new Set<number>();
    seen.set(mark(line), at.add(line.page));
  }
  // Haut ou bas de page d'un document de deux pages : le même texte au bord des deux.
  const margins = perPage.map((l) => new Set([l[0], l[1], l[l.length - 1], l[l.length - 2]]));
  const margin = (line: Line) =>
    pages.length > 1 &&
    nth(margins, line.page).has(line) &&
    seen.get(mark(line))?.size === pages.length;
  /** Ligne sans poste : pied de page, total, reste d'un titre de colonne (« HT »). */
  const aside = (line: Line) =>
    isFolio(textOf(line)) ||
    margin(line) ||
    isDpgfSummary(textOf(line)) ||
    /^(?:ht|h t|ttc|en euros|euros)$/.test(key(textOf(line))) ||
    (seen.get(mark(line))?.size ?? 0) >= Math.max(3, pages.length / 2);

  // Parties du tableau : ce qui suit un en-tête, jusqu'au suivant.
  type Part = { columns: Column[]; body: Line[]; title: string | null };
  const parts: Part[] = [];
  for (const [index, lines] of perPage.entries()) {
    const page = nth(pages, index);
    let i = 0;
    let before: Line[] = [];
    while (i < lines.length) {
      const header = headerAt(lines, i);
      if (header) {
        const last = parts[parts.length - 1];
        const title = before.map(textOf).filter(isTitle).pop() ?? null;
        const same =
          last !== undefined &&
          last.columns.length === header.columns.length &&
          last.columns.every((c, n) => {
            const other = nth(header.columns, n);
            return c.role === other.role && Math.abs(c.x0 - other.x0) < 4;
          });
        // Au-dessus d'un en-tête répété : la fin du tableau d'avant, s'il y reste des postes.
        if (last && before.some((l) => l.pieces.length >= 3)) {
          last.body.push(...before.filter((l) => !aside(l) && textOf(l) !== title));
        }
        if (!same || title !== null) parts.push({ columns: header.columns, body: [], title });
        before = [];
        i = headerEnd(lines, header, page.rules) + 1;
        // La suite de la page appartient à cette partie.
        const next = lines.findIndex((_, n) => n >= i && headerAt(lines, n) !== null);
        const end = next === -1 ? lines.length : next;
        const target = nth(parts, parts.length - 1);
        const own = lines.slice(i, end);
        if (next === -1) target.body.push(...own.filter((l) => !aside(l)));
        else {
          // Un autre tableau commence plus bas : son titre de lot ne fait pas partie de celui-ci.
          const cut = own.length - [...own].reverse().findIndex((l) => isTitle(textOf(l))) - 1;
          const at =
            own.some((l) => isTitle(textOf(l))) && cut >= own.length - 3 ? cut : own.length;
          target.body.push(...own.slice(0, at).filter((l) => !aside(l)));
          before = own.slice(at);
        }
        i = end;
        continue;
      }
      // Page sans en-tête : la suite du tableau de la page d'avant.
      const last = parts[parts.length - 1];
      if (last && lines.findIndex((_, n) => headerAt(lines, n) !== null) === -1) {
        last.body.push(...lines.filter((l) => !aside(l)));
        break;
      }
      before.push(nth(lines, i));
      i += 1;
    }
  }
  if (parts.length === 0) return null;

  const grid: DpgfCell[][] = [ROLES.map((role) => LABELS[role])];
  let doubt = 0;
  let posts = 0;
  for (const part of parts) {
    const used = [...new Set(part.body.map((l) => l.page))];
    const rules = used.flatMap((p) => nth(pages, p).rules);
    const borders = bordersOf(part.columns, part.body, rules);
    const at = part.columns.findIndex((c) => c.role === "designation");
    const left = at === 0 ? nth(part.columns, 0).x0 : nth(borders, at - 1);
    const right = borders[at] ?? nth(part.columns, at).x1;
    const zones = used.flatMap((p) =>
      zonesOf(
        part.body.filter((l) => l.page === p).map((l) => cellsOf(l, part.columns, borders)),
        nth(pages, p).rules,
        left,
        right,
      ),
    );
    const cells = zones.flatMap((z) => z.lines);
    // Bord où la désignation passe à la ligne : la ligne la plus longue d'un poste.
    const edge = Math.max(
      ...cells
        .filter((c) => c.text.designation)
        .flatMap((c) => c.line.pieces.filter((p) => p.x0 + 1 >= left && p.x1 <= right + 1))
        .map((p) => p.x1),
      // Trait à droite de la colonne : le texte va presque jusqu'à lui.
      ruledAt(right, rules) ? right - 8 : left,
    );
    const wraps = wrapsAt(edge, left);
    const starts = cells.filter((c, i) => {
      const over = cells[i - 1];
      return c.text.designation && (!over?.text.designation || !wraps(over, c));
    });
    const low =
      starts.filter((c) => startsLow(c.text.designation) && !isNote(c.text.designation ?? ""))
        .length >
      starts.length * 0.3;
    const coded = cells.filter((c) => valued(c) && c.text.code).length > 0;
    // Hauteur des quantités dans leur case : celle qui laisse le moins de phrases coupées.
    const tries = (["haut", "milieu", "bas"] as const).map((align) => {
      const blocks = acrossPages(
        zones.flatMap((z) => blocksOf(z, align, coded, wraps)),
        wraps,
      );
      return { blocks, faults: faults(blocks, wraps, low) };
    });
    const numbered = numberedBlocks(cells, (c) => {
      const text = c.line.pieces.filter((p) => p.x0 + 1 >= left && p.x0 < edge).pop();
      return text !== undefined && text.x1 < left + (edge - left) * 0.6;
    });
    const best = numbered
      ? { blocks: numbered, faults: 0 }
      : nth(
          tries.sort((a, b) => a.faults - b.faults),
          0,
        );
    doubt += best.faults;
    if (part.title) grid.push([null, part.title, null, null, null, null]);
    const kept = best.blocks.filter((b, i, all) => {
      // Une suite de textes sous le même poste : on remonte jusqu'à lui.
      let up = i - 1;
      while (up >= 0 && !nth(all, up).lines.some((c) => valued(c) || c.text.code)) up -= 1;
      return !describes(b, all[up]);
    });
    for (const block of kept) {
      const row = merged(block);
      // « 12,50 m² » dans la case des quantités.
      const both = row.unit ? null : /^([\d\s.,]+?)\s*(\p{L}.*)$/u.exec(row.quantity ?? "");
      if (both?.[1] && dpgfUnit(both[2])) [, row.quantity, row.unit] = both;
      if (row.unit || row.quantity) {
        posts += 1;
        if (!NO_QUANTITY.test(key(row.quantity ?? "")) && !/^[\d\s.,]+$/.test(row.quantity ?? "")) {
          doubt += 1;
        }
        if ((row.unit ?? "").length > 14) doubt += 1;
      }
      grid.push(ROLES.map((role) => row[role] ?? null));
    }
  }
  if (posts < 2 || doubt > Math.max(1, posts * 0.12)) return null;

  const parsed = parseDpgfGrid(grid);
  if (!parsed) return null;
  const has = (role: Role) => parts.some((p) => p.columns.some((c) => c.role === role));
  return {
    rows: withCodes(parsed.rows.map((row) => ({ ...row, sheetRow: null }))),
    warnings: [
      ...parsed.warnings,
      ...(has("unitPrice") || has("total") ? [] : (["sans_colonne_prix"] as const)),
    ],
  };
}

/** Numéros écrits au début des désignations, quand le tableau n'a pas de colonne pour eux. */
function withCodes(rows: DpgfRow[]): DpgfRow[] {
  const posts = rows.filter((r) => r.kind === "poste");
  if (rows.some((r) => r.code)) return rows;
  if (posts.filter((r) => NUMBERED.test(r.designation)).length < posts.length / 2) return rows;
  return rows.map((row) => {
    const code = NUMBERED.exec(row.designation);
    if (!code?.[1]) return row;
    return { ...row, code: code[1], designation: row.designation.slice(code[0].length) };
  });
}
