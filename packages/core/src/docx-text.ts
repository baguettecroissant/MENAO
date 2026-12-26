/**
 * Texte d'un document Word (F-391, ADR 0560), page par page : ses paragraphes, un titre marqué de
 * `#`, et la numérotation automatique que Word calcule à l'affichage et n'écrit pas dans le texte.
 * Fonction pure : le navigateur ouvre l'archive et donne les trois fichiers XML.
 */
export type DocxParts = {
  /** word/document.xml */
  document: string;
  /** word/styles.xml */
  styles?: string | null;
  /** word/numbering.xml */
  numbering?: string | null;
};

type Style = { name: string; basedOn: string | null; outline: number | null; list: ListRef };
/** Liste et niveau d'un paragraphe ; chacun peut venir du paragraphe, de son style ou du parent. */
type ListRef = { id: string | null; level: number | null };
type Level = { start: number; format: string; text: string };

const attribute = (xml: string, tag: string) =>
  new RegExp(`<w:${tag}\\b[^>]*?\\bw:val="([^"]*)"`).exec(xml)?.[1] ?? null;
const whole = (value: string | null) => (value !== null && /^\d+$/.test(value) ? +value : null);
const block = (xml: string, tag: string) =>
  new RegExp(`<w:${tag}\\b[^>]*?>([\\s\\S]*?)</w:${tag}>`).exec(xml)?.[1] ?? "";
const listRef = (xml: string): ListRef => {
  const inner = block(xml, "numPr");
  return { id: attribute(inner, "numId"), level: whole(attribute(inner, "ilvl")) };
};

function readStyles(xml: string): Map<string, Style> {
  const styles = new Map<string, Style>();
  for (const [, head = "", body = ""] of xml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    const id = /w:styleId="([^"]*)"/.exec(head)?.[1];
    if (!id || !/w:type="paragraph"/.test(head)) continue;
    styles.set(id, {
      name: (attribute(body, "name") ?? "").toLowerCase(),
      basedOn: attribute(body, "basedOn"),
      outline: whole(attribute(body, "outlineLvl")),
      list: listRef(body),
    });
  }
  return styles;
}

function readNumbering(xml: string) {
  const models = new Map<string, Map<number, Level>>();
  for (const [, id = "", body = ""] of xml.matchAll(
    /<w:abstractNum\b[^>]*?w:abstractNumId="([^"]*)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g,
  )) {
    const levels = new Map<number, Level>();
    for (const [, at = "", level = ""] of body.matchAll(
      /<w:lvl\b[^>]*?w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g,
    )) {
      levels.set(+at, {
        start: whole(attribute(level, "start")) ?? 1,
        format: attribute(level, "numFmt") ?? "decimal",
        text: attribute(level, "lvlText") ?? "",
      });
    }
    models.set(id, levels);
  }
  const lists = new Map<string, string>();
  for (const [, id = "", body = ""] of xml.matchAll(
    /<w:num\b[^>]*?w:numId="([^"]*)"[^>]*>([\s\S]*?)<\/w:num>/g,
  )) {
    const model = attribute(body, "abstractNumId");
    if (model !== null) lists.set(id, model);
  }
  return { models, lists };
}

const ROMAN: [number, string][] = [
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];
function counterText(value: number, format: string): string {
  if (format === "decimalZero") return String(value).padStart(2, "0");
  if (/Letter$/.test(format)) {
    const letter = String.fromCharCode(65 + ((value - 1) % 26));
    return format === "lowerLetter" ? letter.toLowerCase() : letter;
  }
  if (/Roman$/.test(format)) {
    let left = value;
    let out = "";
    for (const [size, sign] of ROMAN) {
      for (; left >= size; left -= size) out += sign;
    }
    return format === "lowerRoman" ? out.toLowerCase() : out;
  }
  return String(value);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    const code = hex ? parseInt(hex, 16) : dec ? +dec : null;
    if (code !== null) return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    return ENTITIES[name] ?? all;
  });

/** Pages du document : un saut de page, ou celui que Word a noté au dernier affichage. */
export function docxPages({ document, styles, numbering }: DocxParts): string[] {
  const known = readStyles(styles ?? "");
  const { models, lists } = readNumbering(numbering ?? "");
  const counters = new Map<string, (number | undefined)[]>();
  /** Valeur héritée des styles parents ; une boucle dans le fichier ne bloque pas. */
  const inherited = <T>(id: string | null, read: (style: Style) => T | null): T | null => {
    let style = id === null ? undefined : known.get(id);
    for (let i = 0; style && i < 10; i++) {
      const value = read(style);
      if (value !== null) return value;
      style = style.basedOn === null ? undefined : known.get(style.basedOn);
    }
    return null;
  };
  /** « 5.2. » : le numéro du paragraphe dans sa liste, « - » pour une puce. */
  const numberOf = (list: string, level: number): string => {
    const model = lists.get(list);
    const levels = model === undefined ? undefined : models.get(model);
    const here = levels?.get(level);
    if (model === undefined || !levels || !here) return "";
    if (here.format === "bullet") return "-";
    if (here.format === "none") return "";
    const counts = counters.get(model) ?? [];
    counts[level] = (counts[level] ?? here.start - 1) + 1;
    counts.length = level + 1;
    counters.set(model, counts);
    return here.text.replace(/%(\d)/g, (_, digit: string) => {
      const at = +digit - 1;
      const of = levels.get(at);
      return counterText(counts[at] ?? of?.start ?? 1, of?.format ?? "decimal");
    });
  };

  const pages: string[][] = [[]];
  const body = document.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "");
  for (const chunk of body.split("</w:p>")) {
    const start = chunk.search(/<w:p[ >]/);
    if (start < 0) continue;
    const xml = chunk.slice(start);
    const props = block(xml, "pPr");
    const styleId = attribute(props, "pStyle");
    const name = inherited(styleId, (s) => s.name || null) ?? "";
    const own = listRef(props);
    const list = own.id ?? inherited(styleId, (s) => s.list.id);
    const level = own.level ?? inherited(styleId, (s) => s.list.level) ?? 0;
    const outline =
      whole(attribute(props, "outlineLvl")) ??
      inherited(styleId, (s) => s.outline) ??
      (/^heading \d/.test(name) ? +name.slice(8) - 1 : null);

    let text = "";
    let first = true;
    const flush = () => {
      const line = decode(text).replace(/\s+/g, " ").trim();
      text = "";
      if (!line || /^toc \d/.test(name)) return;
      // Paragraphe coupé par un saut de page : le numéro et le titre ne sont qu'au début.
      const label = first && list !== null && list !== "0" ? numberOf(list, level) : "";
      const mark = first && outline !== null && outline < 6 ? `${"#".repeat(outline + 1)} ` : "";
      first = false;
      pages[pages.length - 1]?.push(`${mark}${label ? `${label} ` : ""}${line}`);
    };
    for (const [tag, written] of xml.matchAll(
      /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\b[^>]*\/>|<w:cr\/>|<w:lastRenderedPageBreak\/>/g,
    )) {
      if (written !== undefined) text += written;
      else if (/lastRendered|w:type="page"/.test(tag)) {
        flush();
        if ((pages[pages.length - 1]?.length ?? 0) > 0) pages.push([]);
      } else text += " ";
    }
    flush();
  }
  return pages
    .map((lines) => lines.join("\n"))
    .filter((page, i, all) => page || i < all.length - 1);
}
