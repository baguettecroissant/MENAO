/**
 * Habillage des PDF (lot 116, F-307, ADR 0499) : trois modèles et six couleurs pour le devis, les
 * factures (acomptes compris) et les avenants. Seuls l'en-tête, l'encadré client, l'en-tête du
 * tableau, les lignes et le total changent : le texte, les mentions et l'ordre restent les mêmes.
 * « Classique » en bleu reproduit à l'identique le document d'avant le lot.
 */
import { type PDFImage, type RGB, rgb } from "pdf-lib";
import {
  DEFAULT_DOCUMENT_STYLE,
  DOCUMENT_COLORS,
  hexToRgb,
  type DocumentStyle,
  type DocumentTemplate,
} from "../../core/src/document-style.ts";
import { COLOR, CONTENT, PAGE, type Canvas, drawIssuer, fitLogo, wrap } from "./pdf-layout.ts";

const WHITE = rgb(1, 1, 1);

export type Theme = {
  template: DocumentTemplate;
  primary: RGB;
  soft: RGB;
  /** Tableau des lignes : bandeau d'en-tête, taille du texte, interlignes et marge des lignes. */
  table: {
    band: number;
    bandPad: number;
    label: number;
    after: number;
    size: number;
    line: number;
    descSize: number;
    descLine: number;
    pad: number;
    /** Titre de partie (lot 111) : espace avant, décalage du texte, taille, hauteur. */
    section: { before: number; offset: number; size: number; after: number };
    /** Hauteur de la ligne de sous-total d'une partie. */
    subtotal: number;
  };
};

const TABLE: Record<"normal" | "compact", Theme["table"]> = {
  normal: {
    band: 18,
    bandPad: 5,
    label: 8,
    after: 8,
    size: 9,
    line: 11,
    descSize: 7.5,
    descLine: 9.5,
    pad: 8,
    section: { before: 6, offset: 10, size: 9.5, after: 16 },
    subtotal: 16,
  },
  compact: {
    band: 15,
    bandPad: 4,
    label: 7.5,
    after: 6,
    size: 8.5,
    line: 10,
    descSize: 7,
    descLine: 8.5,
    pad: 5,
    section: { before: 4, offset: 9, size: 9, after: 13 },
    subtotal: 13,
  },
};

const color = (hex: string) => rgb(...hexToRgb(hex));

/** Mélange avec le blanc (0 : la couleur, 1 : blanc), pour les textes secondaires du bandeau. */
const lighten = (c: RGB, amount: number) =>
  rgb(
    c.red + (1 - c.red) * amount,
    c.green + (1 - c.green) * amount,
    c.blue + (1 - c.blue) * amount,
  );

export function documentTheme(style: DocumentStyle = DEFAULT_DOCUMENT_STYLE): Theme {
  const palette = DOCUMENT_COLORS[style.color] ?? DOCUMENT_COLORS.bleu;
  // Bleu MENAO : les valeurs exactes d'avant le lot, pour un PDF identique.
  const blue = style.color === "bleu";
  return {
    template: style.template,
    primary: blue ? COLOR.primary : color(palette.hex),
    soft: blue ? COLOR.soft : color(palette.soft),
    table: TABLE[style.template === "compact" ? "compact" : "normal"],
  };
}

/**
 * Coordonnées regroupées sur peu de lignes (« a · b · c »), sans couper un élément tant qu'il
 * tient sur une ligne.
 */
function joinItems(c: Canvas, items: string[], size: number, width: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const item of items.filter(Boolean)) {
    const candidate = current ? `${current} · ${item}` : item;
    if (c.fonts.regular.widthOfTextAtSize(candidate, size) <= width) {
      current = candidate;
      continue;
    }
    if (current) out.push(current);
    const parts = wrap(item, c.fonts.regular, size, width);
    current = parts.pop() ?? "";
    out.push(...parts);
  }
  if (current) out.push(current);
  return out;
}

export type HeaderLine = { text: string; bold?: boolean; muted?: boolean } | null;

export type HeaderBlock = {
  issuer: { name: string; lines: string[]; logo: PDFImage | null };
  issuerWidth: number;
  title: string;
  titleSize: number;
  titleWidth: number;
  /** Trois lignes de références sous le titre (numéro, date, validité…) ; null : ligne vide. */
  lines: HeaderLine[];
  linesWidth: number;
};

/** En-tête : l'entreprise à gauche, le titre et les références à droite. Place `c.y` dessous. */
export function drawHeader(c: Canvas, theme: Theme, h: HeaderBlock) {
  const right = PAGE.width - PAGE.margin;
  if (theme.template === "moderne") return modernHeader(c, theme, h);
  if (theme.template === "compact") return compactHeader(c, theme, h);
  const top = c.y;
  const left = drawIssuer(c, top, h.issuer, h.issuerWidth);
  c.text(h.title, right - h.titleWidth, top - 18, h.titleSize, {
    bold: true,
    color: theme.primary,
    align: "right",
    width: h.titleWidth,
  });
  h.lines.forEach((line, i) => {
    if (!line) return;
    c.text(line.text, right - h.linesWidth, top - 34 - i * 12, 9, {
      bold: line.bold,
      ...(line.muted ? { color: COLOR.muted } : {}),
      align: "right",
      width: h.linesWidth,
    });
  });
  c.y = Math.min(left, top - 58) - 18;
}

/**
 * Moderne : bandeau de couleur en haut de page, textes en blanc ; logo réduit sur fond blanc, à
 * gauche du nom, et coordonnées regroupées pour garder un bandeau bas.
 */
function modernHeader(c: Canvas, theme: Theme, h: HeaderBlock) {
  const right = PAGE.width - PAGE.margin;
  const top = PAGE.height - 30;
  const logo = h.issuer.logo
    ? fitLogo(h.issuer.logo.width, h.issuer.logo.height, { width: 96, height: 44 })
    : null;
  const textX = logo ? PAGE.margin + logo.width + 16 : PAGE.margin;
  const details = joinItems(c, h.issuer.lines, 8, h.issuerWidth - (textX - PAGE.margin));
  const issuerBottom = top - 13 - details.length * 10.5;
  const bottom = Math.min(issuerBottom, top - (logo?.height ?? 0), top - 58) - 16;
  c.page.drawRectangle({
    x: 0,
    y: bottom,
    width: PAGE.width,
    height: PAGE.height - bottom,
    color: theme.primary,
  });
  if (h.issuer.logo && logo) {
    c.page.drawRectangle({
      x: PAGE.margin - 4,
      y: top - logo.height - 4,
      width: logo.width + 8,
      height: logo.height + 8,
      color: WHITE,
    });
    c.page.drawImage(h.issuer.logo, { x: PAGE.margin, y: top - logo.height, ...logo });
  }
  const soft = lighten(theme.primary, 0.78);
  c.text(h.issuer.name, textX, top - 13, 13, { bold: true, color: WHITE });
  details.forEach((part, i) => c.text(part, textX, top - 13 - (i + 1) * 10.5, 8, { color: soft }));
  c.text(h.title, right - h.titleWidth, top - 18, h.titleSize, {
    bold: true,
    color: WHITE,
    align: "right",
    width: h.titleWidth,
  });
  h.lines.forEach((line, i) => {
    if (!line) return;
    c.text(line.text, right - h.linesWidth, top - 34 - i * 12, 9, {
      bold: line.bold,
      color: line.muted ? soft : WHITE,
      align: "right",
      width: h.linesWidth,
    });
  });
  c.y = bottom - 22;
}

/** Compact : logo réduit, coordonnées sur peu de lignes, titre plus petit et filet de couleur. */
function compactHeader(c: Canvas, theme: Theme, h: HeaderBlock) {
  const right = PAGE.width - PAGE.margin;
  const top = c.y;
  let y = top;
  if (h.issuer.logo) {
    const size = fitLogo(h.issuer.logo.width, h.issuer.logo.height, { width: 100, height: 36 });
    c.page.drawImage(h.issuer.logo, { x: PAGE.margin, y: top - size.height, ...size });
    y -= size.height + 5;
  }
  c.text(h.issuer.name, PAGE.margin, y - 11, 11, { bold: true });
  let left = y - 11;
  for (const part of joinItems(c, h.issuer.lines, 7.5, h.issuerWidth)) {
    left -= 9.5;
    c.text(part, PAGE.margin, left, 7.5, { color: COLOR.muted });
  }
  c.text(h.title, right - h.titleWidth, top - 14, Math.min(h.titleSize, 15), {
    bold: true,
    color: theme.primary,
    align: "right",
    width: h.titleWidth,
  });
  h.lines.forEach((line, i) => {
    if (!line) return;
    c.text(line.text, right - h.linesWidth, top - 27 - i * 10, 8, {
      bold: line.bold,
      ...(line.muted ? { color: COLOR.muted } : {}),
      align: "right",
      width: h.linesWidth,
    });
  });
  const bottom = Math.min(left, top - 47) - 8;
  c.page.drawLine({
    start: { x: PAGE.margin, y: bottom },
    end: { x: right, y: bottom },
    thickness: 1.2,
    color: theme.primary,
  });
  c.y = bottom - 8;
}

/** Encadré du client et du chantier. */
export function drawParties(
  c: Canvas,
  theme: Theme,
  p: { clientLabel: string; siteLabel: string; clientLines: string[]; siteLines: string[] },
) {
  const boxLines = Math.max(p.clientLines.length, p.siteLines.length + 1);
  const colX = PAGE.margin + CONTENT / 2 + 8;
  if (theme.template === "compact") {
    const height = 16 + boxLines * 10;
    const label = { bold: true, color: theme.primary };
    c.text(p.clientLabel, PAGE.margin, c.y - 10, 7.5, label);
    c.text(p.siteLabel, colX, c.y - 10, 7.5, label);
    p.clientLines.forEach((line, i) =>
      c.text(line, PAGE.margin, c.y - 21 - i * 10, 8.5, { bold: i === 0 }),
    );
    p.siteLines.forEach((line, i) => c.text(line, colX, c.y - 21 - i * 10, 8.5));
    c.y -= height + 2;
    return;
  }
  const boxHeight = 22 + boxLines * 11;
  if (theme.template === "moderne") {
    for (const x of [PAGE.margin, colX - 10]) {
      c.page.drawRectangle({
        x,
        y: c.y - boxHeight + 4,
        width: 2,
        height: boxHeight - 8,
        color: theme.primary,
      });
    }
  } else {
    c.page.drawRectangle({
      x: PAGE.margin,
      y: c.y - boxHeight,
      width: CONTENT,
      height: boxHeight,
      color: theme.soft,
    });
  }
  const label = { bold: true, color: theme.template === "moderne" ? theme.primary : COLOR.muted };
  c.text(p.clientLabel, PAGE.margin + 10, c.y - 14, 8, label);
  c.text(p.siteLabel, colX, c.y - 14, 8, label);
  p.clientLines.forEach((line, i) =>
    c.text(line, PAGE.margin + 10, c.y - 27 - i * 11, 9, { bold: i === 0 }),
  );
  p.siteLines.forEach((line, i) => c.text(line, colX, c.y - 27 - i * 11, 9));
  c.y -= boxHeight + 6;
}

export type TableColumn = { label: string; x: number; width?: number; align?: "right" };

/** En-tête du tableau : fond pâle, ou de couleur avec le texte en blanc (Moderne). */
export function drawTableHeader(c: Canvas, theme: Theme, columns: TableColumn[]) {
  const t = theme.table;
  c.ensure(t.band + 4);
  c.y -= t.band;
  const modern = theme.template === "moderne";
  c.page.drawRectangle({
    x: PAGE.margin,
    y: c.y - t.bandPad,
    width: CONTENT,
    height: t.band,
    color: modern ? theme.primary : theme.soft,
  });
  for (const column of columns) {
    c.text(column.label, column.x, c.y, t.label, {
      bold: true,
      color: modern ? WHITE : COLOR.muted,
      ...(column.align ? { align: column.align, width: column.width } : {}),
    });
  }
  c.y -= t.after;
}

/** Fond d'une ligne du tableau (Compact : une ligne sur deux), à dessiner avant son texte. */
export function rowBackground(c: Canvas, theme: Theme, index: number, height: number) {
  if (theme.template !== "compact" || index % 2 === 0) return;
  c.page.drawRectangle({
    x: PAGE.margin,
    y: c.y - height,
    width: CONTENT,
    height,
    color: theme.soft,
  });
}

/** Séparation après une ligne : filet, sauf en Compact où les fonds alternés suffisent. */
export function rowEnd(c: Canvas, theme: Theme) {
  if (theme.template !== "compact") c.rule();
}

/**
 * Fond de la dernière ligne des totaux (total TTC, net à payer…) ; renvoie la couleur de son
 * texte (blanc sur la couleur en Moderne).
 */
export function totalBand(c: Canvas, theme: Theme, x: number, width: number): RGB | undefined {
  const modern = theme.template === "moderne";
  c.page.drawRectangle({
    x,
    y: c.y - 5,
    width,
    height: 18,
    color: modern ? theme.primary : theme.soft,
  });
  return modern ? WHITE : undefined;
}
