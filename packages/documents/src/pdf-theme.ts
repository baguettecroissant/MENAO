/**
 * Habillage des PDF (lot 116, F-307, ADR 0499 ; mise en page reprise en F-377, ADR 0547) : trois
 * modèles et six couleurs pour le devis, les factures (acomptes compris) et les avenants. Seuls
 * l'en-tête, l'encadré client, l'en-tête du tableau, les lignes et le total changent : le texte,
 * les mentions et l'ordre restent les mêmes.
 */
import { type PDFImage, type RGB, rgb } from "pdf-lib";
import {
  DEFAULT_DOCUMENT_STYLE,
  DOCUMENT_COLORS,
  hexToRgb,
  type DocumentStyle,
  type DocumentTemplate,
} from "../../core/src/document-style.ts";
import {
  COLOR,
  CONTENT,
  PAGE,
  type Canvas,
  type TextItem,
  fitLogo,
  textBlock,
  wrap,
} from "./pdf-layout.ts";
import type { IssuerParts } from "./quote-model.ts";

export const WHITE = rgb(1, 1, 1);
/** Hauteur d'une majuscule, en part de la taille du texte (Helvetica). */
export const CAP = 0.72;

export type Theme = {
  template: DocumentTemplate;
  primary: RGB;
  soft: RGB;
  /** Tableau des lignes : bandeau d'en-tête, tailles, interlignes et marges des lignes. */
  table: {
    band: number;
    bandPad: number;
    label: number;
    size: number;
    line: number;
    descSize: number;
    descLine: number;
    padTop: number;
    padBottom: number;
    /** Titre de partie (lot 111) : espace avant, taille, espace sous le texte. */
    section: { before: number; size: number; after: number };
    /** Hauteur de la ligne de sous-total d'une partie. */
    subtotal: number;
  };
  /** Totaux : interligne, taille, puis hauteur du bandeau et taille du dernier montant. */
  totals: { line: number; size: number; band: number; label: number; last: number };
};

const TABLE: Record<"normal" | "compact", Pick<Theme, "table" | "totals">> = {
  normal: {
    table: {
      band: 18,
      bandPad: 5.5,
      label: 8,
      size: 9,
      line: 11.5,
      descSize: 8,
      descLine: 10,
      padTop: 6,
      padBottom: 7,
      section: { before: 9, size: 10, after: 6 },
      subtotal: 18,
    },
    totals: { line: 14, size: 9, band: 25, label: 11, last: 12.5 },
  },
  compact: {
    table: {
      band: 15,
      bandPad: 4.5,
      label: 7.5,
      size: 8.5,
      line: 10,
      descSize: 7.5,
      descLine: 9,
      padTop: 4.2,
      padBottom: 4.8,
      section: { before: 5, size: 9, after: 5 },
      subtotal: 14,
    },
    totals: { line: 12, size: 8.5, band: 20, label: 9.5, last: 11 },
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
  // Bleu MENAO : les valeurs exactes d'avant le lot 116.
  const blue = style.color === "bleu";
  return {
    template: style.template,
    primary: blue ? COLOR.primary : color(palette.hex),
    soft: blue ? COLOR.soft : color(palette.soft),
    ...TABLE[style.template === "compact" ? "compact" : "normal"],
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
  issuer: { name: string; parts: IssuerParts; logo: PDFImage | null };
  title: string;
  titleSize: number;
  titleWidth: number;
  /** Trois lignes de références sous le titre (numéro, date, validité…) ; null : ligne vide. */
  lines: HeaderLine[];
  linesWidth: number;
};

/** En-tête : l'entreprise à gauche, le titre et les références à droite. Place `c.y` dessous. */
export function drawHeader(c: Canvas, theme: Theme, h: HeaderBlock) {
  if (theme.template === "moderne") return modernHeader(c, theme, h);
  if (theme.template === "compact") return compactHeader(c, theme, h);
  classicHeader(c, theme, h);
}

/** Largeur laissée à l'entreprise : jusqu'aux références, sans jamais les toucher. */
function issuerWidth(c: Canvas, h: HeaderBlock, titleSize: number, lineSize: number): number {
  const widest = Math.max(
    c.fonts.bold.widthOfTextAtSize(h.title, titleSize),
    ...h.lines.map((line) =>
      line
        ? (line.bold ? c.fonts.bold : c.fonts.regular).widthOfTextAtSize(line.text, lineSize)
        : 0,
    ),
  );
  return Math.min(330, CONTENT - widest - 24);
}

/** Titre et références, alignés à droite. */
function references(
  c: Canvas,
  h: HeaderBlock,
  o: {
    top: number;
    title: number;
    first: number;
    size: number;
    line: number;
    ink?: RGB;
    soft: RGB;
  },
  titleColor: RGB,
) {
  const right = PAGE.width - PAGE.margin;
  c.text(h.title, right - h.titleWidth, o.top, o.title, {
    bold: true,
    color: titleColor,
    align: "right",
    width: h.titleWidth,
  });
  h.lines.forEach((line, i) => {
    if (!line) return;
    c.text(line.text, right - h.linesWidth, o.top - o.first - i * o.line, o.size, {
      bold: line.bold,
      ...(line.muted ? { color: o.soft } : o.ink ? { color: o.ink } : {}),
      align: "right",
      width: h.linesWidth,
    });
  });
}

/**
 * Classique : logo, nom, adresse et contact, puis les mentions de l'entreprise regroupées. Un logo
 * carré se place à gauche du nom, un logo large au-dessus (F-377).
 */
function classicHeader(c: Canvas, theme: Theme, h: HeaderBlock) {
  const top = c.y;
  const width = issuerWidth(c, h, h.titleSize, 9);
  const logo = h.issuer.logo ? fitLogo(h.issuer.logo.width, h.issuer.logo.height) : null;
  const beside = logo !== null && logo.width <= 80;
  if (h.issuer.logo && logo) {
    c.page.drawImage(h.issuer.logo, { x: PAGE.margin, y: top - logo.height, ...logo });
  }
  const { tradeName, address, legal, contact } = h.issuer.parts;
  const indent = beside ? logo.width + 14 : 0;
  const nameTop = logo && !beside ? top - logo.height - 8 : top;
  const muted = { size: 8.5, color: COLOR.muted };
  const identity = textBlock(
    c.fonts,
    [
      { text: h.issuer.name, size: 13, bold: true },
      ...(tradeName ? [{ text: tradeName, size: 9.5, before: 1 }] : []),
      ...[...address, contact]
        .filter(Boolean)
        .map((text, i): TextItem => ({ text, ...muted, before: i === 0 ? 2 : 0 })),
    ],
    width - indent,
  );
  c.block(identity, PAGE.margin + indent, nameTop + 3);
  // Mentions de l'entreprise sous le logo et les références, sur toute la largeur.
  const legalTop = Math.min(nameTop + 3 - identity.height - 5, top - 60);
  const mentions = textBlock(
    c.fonts,
    joinItems(c, legal, 8, CONTENT).map((text) => ({ text, size: 8, color: COLOR.muted })),
    CONTENT + 1,
  );
  c.block(mentions, PAGE.margin, legalTop);
  references(
    c,
    h,
    { top: top - 16, title: h.titleSize, first: 18, size: 9, line: 12.5, soft: COLOR.muted },
    theme.primary,
  );
  c.y = legalTop - mentions.height - 16;
}

/** Coordonnées puis mentions, chacune sur peu de lignes (Moderne et Compact). */
const issuerDetails = (
  c: Canvas,
  { tradeName, address, legal, contact }: IssuerParts,
  size: number,
  width: number,
) => [
  ...joinItems(c, [tradeName ?? "", ...address, contact], size, width),
  ...joinItems(c, legal, size, width),
];

/**
 * Moderne : bandeau de couleur en haut de page, textes en blanc ; logo réduit sur fond blanc, à
 * gauche du nom, et coordonnées regroupées pour garder un bandeau bas.
 */
function modernHeader(c: Canvas, theme: Theme, h: HeaderBlock) {
  const top = PAGE.height - 30;
  const logo = h.issuer.logo
    ? fitLogo(h.issuer.logo.width, h.issuer.logo.height, { width: 96, height: 44 })
    : null;
  const textX = logo ? PAGE.margin + logo.width + 22 : PAGE.margin;
  const width = issuerWidth(c, h, h.titleSize, 9) - (textX - PAGE.margin);
  const names = wrap(h.issuer.name, c.fonts.bold, 13, width);
  const details = issuerDetails(c, h.issuer.parts, 8, width);
  const nameBottom = top - 13 - (names.length - 1) * 15;
  const issuerBottom = nameBottom - details.length * 10.5;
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
      x: PAGE.margin,
      y: top - logo.height - 4,
      width: logo.width + 8,
      height: logo.height + 8,
      color: WHITE,
    });
    c.page.drawImage(h.issuer.logo, { x: PAGE.margin + 4, y: top - logo.height, ...logo });
  }
  const soft = lighten(theme.primary, 0.78);
  names.forEach((part, i) =>
    c.text(part, textX, top - 13 - i * 15, 13, { bold: true, color: WHITE }),
  );
  details.forEach((part, i) =>
    c.text(part, textX, nameBottom - (i + 1) * 10.5 - 1, 8, { color: soft }),
  );
  references(
    c,
    h,
    { top: top - 18, title: h.titleSize, first: 16, size: 9, line: 12, ink: WHITE, soft },
    WHITE,
  );
  c.y = bottom - 20;
}

/** Compact : logo réduit, coordonnées sur peu de lignes, titre plus petit et filet de couleur. */
function compactHeader(c: Canvas, theme: Theme, h: HeaderBlock) {
  const right = PAGE.width - PAGE.margin;
  const top = c.y;
  const size = Math.min(h.titleSize, 15);
  const logo = h.issuer.logo
    ? fitLogo(h.issuer.logo.width, h.issuer.logo.height, { width: 100, height: 36 })
    : null;
  if (h.issuer.logo && logo) {
    c.page.drawImage(h.issuer.logo, { x: PAGE.margin, y: top - logo.height, ...logo });
  }
  const textX = logo ? PAGE.margin + logo.width + 12 : PAGE.margin;
  const width = issuerWidth(c, h, size, 8) - (textX - PAGE.margin);
  const identity = textBlock(
    c.fonts,
    [
      { text: h.issuer.name, size: 11, bold: true },
      ...issuerDetails(c, h.issuer.parts, 7.5, width).map((text, i): TextItem => ({
        text,
        size: 7.5,
        color: COLOR.muted,
        before: i === 0 ? 0 : -1,
      })),
    ],
    width + 1,
  );
  c.block(identity, textX, top + 3);
  references(
    c,
    h,
    { top: top - 11, title: size, first: 13, size: 8, line: 10, soft: COLOR.muted },
    theme.primary,
  );
  const bottom = Math.min(top + 3 - identity.height, top - (logo?.height ?? 0), top - 44) - 8;
  c.page.drawLine({
    start: { x: PAGE.margin, y: bottom },
    end: { x: right, y: bottom },
    thickness: 1.2,
    color: theme.primary,
  });
  c.y = bottom - 8;
}

/**
 * Rappel en haut des pages suivantes : l'entreprise à gauche, le document à droite (F-377). Une
 * page égarée se rattache ainsi à son devis ou à sa facture.
 */
export function repeatHeader(c: Canvas, theme: Theme, issuer: string, reference: string) {
  const right = PAGE.width - PAGE.margin;
  const modern = theme.template === "moderne";
  c.runningHeader = () => {
    const y = PAGE.height - (modern ? 17 : 34);
    if (modern) {
      c.page.drawRectangle({
        x: 0,
        y: PAGE.height - 28,
        width: PAGE.width,
        height: 28,
        color: theme.primary,
      });
    }
    const name = wrap(issuer, c.fonts.bold, 8.5, CONTENT / 2)[0] ?? "";
    c.text(name, PAGE.margin, y, 8.5, { bold: true, ...(modern ? { color: WHITE } : {}) });
    c.text(reference, right - 260, y, 8.5, {
      color: modern ? WHITE : COLOR.muted,
      align: "right",
      width: 260,
    });
    if (!modern) {
      c.page.drawLine({
        start: { x: PAGE.margin, y: y - 7 },
        end: { x: right, y: y - 7 },
        thickness: theme.template === "compact" ? 1.2 : 0.6,
        color: theme.template === "compact" ? theme.primary : COLOR.line,
      });
    }
    c.y = PAGE.height - (modern ? 44 : 54);
  };
}

/**
 * Encadré du client et du chantier. Sans adresse de chantier (facture libre), le client reste seul
 * (F-377) ; une adresse longue passe à la ligne dans sa colonne.
 */
export function drawParties(
  c: Canvas,
  theme: Theme,
  p: { clientLabel: string; siteLabel: string; clientLines: string[]; siteLines: string[] },
) {
  const compact = theme.template === "compact";
  const inset = compact ? 0 : 10;
  const colX = PAGE.margin + CONTENT / 2 + 8;
  const site = p.siteLines.some((line) => line.trim() !== "");
  const label = compact ? 7.5 : 8;
  const size = compact ? 8.5 : 9;
  const tint = theme.template === "classique" ? COLOR.muted : theme.primary;
  const column = (title: string, lines: string[], width: number, strong: boolean) =>
    textBlock(
      c.fonts,
      [
        { text: title, size: label, bold: true, color: tint },
        ...lines.filter(Boolean).map((text, i): TextItem => ({
          text,
          size: strong && i === 0 ? size + 1 : size,
          bold: strong && i === 0,
          before: i === 0 ? 2 : compact ? -1.5 : -0.5,
        })),
      ],
      width,
    );
  const half = CONTENT / 2 - inset - 12;
  const client = column(p.clientLabel, p.clientLines, site ? half : CONTENT - inset * 2, true);
  const place = site ? column(p.siteLabel, p.siteLines, half, false) : null;
  const inner = Math.max(client.height, place?.height ?? 0);
  const height = compact ? inner : inner + 17;
  if (theme.template === "moderne") {
    for (const x of site ? [PAGE.margin, colX - 10] : [PAGE.margin]) {
      c.page.drawRectangle({ x, y: c.y - height + 4, width: 2, height: height - 8, color: tint });
    }
  } else if (!compact) {
    c.page.drawRectangle({
      x: PAGE.margin,
      y: c.y - height,
      width: CONTENT,
      height,
      color: theme.soft,
    });
  }
  const top = c.y - (compact ? 0 : 5);
  c.block(client, PAGE.margin + inset, top);
  if (place) c.block(place, colX, top);
  c.y -= height + (compact ? 6 : 8);
}

export type TableColumn = { label: string; x: number; width?: number; align?: "right" };

/** En-tête du tableau : fond pâle, ou de couleur avec le texte en blanc (Moderne). */
export function drawTableHeader(c: Canvas, theme: Theme, columns: TableColumn[]) {
  const t = theme.table;
  c.y -= t.band;
  const modern = theme.template === "moderne";
  c.page.drawRectangle({
    x: PAGE.margin,
    y: c.y,
    width: CONTENT,
    height: t.band,
    color: modern ? theme.primary : theme.soft,
  });
  for (const column of columns) {
    c.text(column.label, column.x, c.y + t.bandPad + 0.6, t.label, {
      bold: true,
      color: modern ? WHITE : COLOR.muted,
      ...(column.align ? { align: column.align, width: column.width } : {}),
    });
  }
}
