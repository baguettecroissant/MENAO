/**
 * Tableau des lignes et bloc des totaux, partagés par le devis, les factures et l'avenant (F-377,
 * ADR 0547). Les colonnes de valeurs prennent la place de leur contenu, la désignation le reste ;
 * un titre de partie ne reste jamais seul en bas de page, ni un sous-total ou un total seul en haut
 * de la suivante.
 */
import type { RGB } from "pdf-lib";
import { COLOR, CONTENT, PAGE, type Canvas, type TextItem, textBlock, wrap } from "./pdf-layout.ts";
import { CAP, WHITE, drawTableHeader, type TableColumn, type Theme } from "./pdf-theme.ts";
import type { DocumentRow } from "./quote-model.ts";

/** Marge intérieure du tableau, à gauche et à droite. */
const INSET = 6;
const RIGHT = PAGE.width - PAGE.margin;

const VALUES = ["quantity", "unit", "unitPrice", "vat", "total"] as const;
export type ValueKey = (typeof VALUES)[number];
/** Largeur minimale de chaque colonne et espace qui la sépare de la suivante (à sa droite). */
const COLUMN: Record<ValueKey, { min: number; gap: number }> = {
  quantity: { min: 28, gap: 5 },
  unit: { min: 32, gap: 10 },
  unitPrice: { min: 50, gap: 12 },
  vat: { min: 26, gap: 12 },
  total: { min: 58, gap: 0 },
};
/** Une unité libre peut compter 20 caractères : au-delà, elle passe à la ligne sous elle-même. */
const UNIT_MAX = 58;
/** Lignes de détail tenues ensemble ; un détail plus long continue sur la page suivante. */
const DESCRIPTION_LINES = 14;
/** Place des jambages sous la dernière ligne d'un morceau de détail. */
const DESCENT = 2.5;

export type TableLabels = { designation: string } & Partial<Record<ValueKey, string>>;

/** Ligne du tableau ; `tag` : première colonne facultative (plus-value ou moins-value). */
export type TableRow = DocumentRow & { tag?: { text: string; color: RGB } };

/** Morceau de page dont la hauteur est connue ; `keep` : ne pas le séparer du suivant. */
export type Piece = { height: number; draw: () => void; keep?: boolean };

/** Morceaux tenus ensemble à partir de `from` ; plus haut qu'une page, le groupe se coupe. */
function groupAt(pieces: readonly Piece[], from: number) {
  let end = from;
  let height = pieces[from]?.height ?? 0;
  while (pieces[end]?.keep && end + 1 < pieces.length) height += pieces[++end]?.height ?? 0;
  const whole = height < PAGE.height - PAGE.margin * 2 - PAGE.footer - 60;
  return { end, height, whole };
}

/**
 * Dessine des morceaux à la suite : ceux que `keep` relie passent ensemble à la page suivante.
 * `onBreak` : à dessiner en haut de cette page (en-tête du tableau).
 */
export function drawPieces(c: Canvas, pieces: Piece[], onBreak: () => void) {
  for (let i = 0; i < pieces.length;) {
    const { end, height, whole } = groupAt(pieces, i);
    if (whole && c.ensure(height)) onBreak();
    for (; i <= end; i++) {
      const piece = pieces[i];
      if (!piece) continue;
      if (!whole && c.ensure(piece.height)) onBreak();
      piece.draw();
    }
  }
}

type Column = { key: ValueKey; x: number; width: number; align?: "right" };

/** Tableau paginé, puis `tail` (les totaux) tenu avec la dernière ligne. */
export function drawTable(
  c: Canvas,
  theme: Theme,
  o: { labels: TableLabels; rows: TableRow[]; tagLabel?: string; tail?: Piece },
) {
  const t = theme.table;
  const { regular, bold } = c.fonts;
  const keys = VALUES.filter((key) => o.labels[key] !== undefined);

  // Colonnes, de droite à gauche.
  const columns: Column[] = [];
  let edge = RIGHT - INSET;
  for (const key of [...keys].reverse()) {
    const { min, gap } = COLUMN[key];
    if (columns.length > 0) edge -= gap;
    const widest = Math.max(
      min,
      bold.widthOfTextAtSize(o.labels[key] ?? "", t.label),
      ...o.rows.map((row) =>
        (row.kind === "subtotal" ? bold : regular).widthOfTextAtSize(row[key], t.size),
      ),
    );
    const width = key === "unit" ? Math.min(widest, UNIT_MAX) : widest;
    columns.unshift({ key, x: edge - width, width, ...(key === "unit" ? {} : { align: "right" }) });
    edge -= width;
  }
  const tagWidth = o.tagLabel ? 58 : 0;
  const textX = PAGE.margin + INSET + tagWidth;
  const textWidth = edge - 12 - textX;

  const header = () => {
    const heads: TableColumn[] = [
      ...(o.tagLabel ? [{ label: o.tagLabel, x: PAGE.margin + INSET }] : []),
      { label: o.labels.designation, x: textX },
      ...columns.map(({ key, x, width, align }) => ({
        label: o.labels[key] ?? "",
        x,
        width,
        ...(align ? { align } : {}),
      })),
    ];
    drawTableHeader(c, theme, heads);
  };

  let shade = 0;
  const shadeRow = (height: number) =>
    c.page.drawRectangle({
      x: PAGE.margin,
      y: c.y - height,
      width: CONTENT,
      height,
      color: theme.soft,
    });

  const line = (row: TableRow): Piece[] => {
    const option = row.kind === "option";
    const designation = wrap(row.designation, regular, t.size, textWidth);
    const details = row.description ? wrap(row.description, regular, t.descSize, textWidth) : [];
    const long = details.length > DESCRIPTION_LINES + 3;
    const description = long ? details.slice(0, DESCRIPTION_LINES) : details;
    const unitColumn = columns.find((column) => column.key === "unit");
    const units = unitColumn ? wrap(row.unit, regular, t.size, unitColumn.width) : [row.unit];
    const lines = Math.max(
      (designation.length - 1) * t.line + description.length * t.descLine,
      (units.length - 1) * t.line,
    );
    const height = t.padTop + t.size * CAP + lines + (long ? DESCENT : t.padBottom);
    // Compact : une ligne sur deux sur fond pâle, à partir du début de chaque partie.
    const shaded = theme.template === "compact" && shade++ % 2 === 1;
    const rule = () => {
      if (theme.template !== "compact") c.rule();
    };
    let page = c.page;
    const main: Piece = {
      height,
      draw: () => {
        page = c.page;
        if (shaded) shadeRow(height);
        const first = c.y - t.padTop - t.size * CAP;
        const ink = option ? { color: COLOR.muted } : {};
        if (row.tag) {
          c.text(row.tag.text, PAGE.margin + INSET, first, t.size - 1, {
            bold: true,
            color: row.tag.color,
          });
        }
        designation.forEach((text, i) => c.text(text, textX, first - i * t.line, t.size, ink));
        const under = first - (designation.length - 1) * t.line;
        description.forEach((text, i) =>
          c.text(text, textX, under - (i + 1) * t.descLine - 0.5, t.descSize, {
            color: COLOR.muted,
          }),
        );
        for (const { key, x, width, align } of columns) {
          if (key === "unit") {
            units.forEach((text, i) => c.text(text, x, first - i * t.line, t.size, ink));
          } else {
            c.text(row[key], x, first, t.size, { ...ink, ...(align ? { align, width } : {}) });
          }
        }
        c.y -= height;
        if (!long) rule();
      },
    };
    const pieces = [main];
    for (let from = description.length; from < details.length; from += DESCRIPTION_LINES) {
      const chunk = details.slice(from, from + DESCRIPTION_LINES);
      const end = from + DESCRIPTION_LINES >= details.length;
      const rest = chunk.length * t.descLine - DESCENT + (end ? t.padBottom : DESCENT);
      pieces.push({
        height: rest,
        draw: () => {
          // Suite sur une nouvelle page : un peu d'air sous l'en-tête du tableau.
          if (c.page !== page) c.y -= 4;
          page = c.page;
          if (shaded) shadeRow(rest);
          chunk.forEach((text, i) =>
            c.text(text, textX, c.y + DESCENT - (i + 1) * t.descLine, t.descSize, {
              color: COLOR.muted,
            }),
          );
          c.y -= rest;
          if (end) rule();
        },
      });
    }
    return pieces;
  };

  /** Titre de partie, sur toute la largeur. */
  const section = (row: TableRow): Piece => {
    shade = 0;
    const s = t.section;
    const titles = wrap(row.designation, bold, s.size, CONTENT - INSET * 2);
    const text = s.size * CAP + (titles.length - 1) * (s.size + 2);
    const modern = theme.template === "moderne";
    return {
      height: s.before + text + s.after,
      keep: true,
      draw: () => {
        const bottom = c.y - s.before - text - s.after;
        if (modern) {
          c.page.drawRectangle({
            x: PAGE.margin,
            y: bottom,
            width: CONTENT,
            height: text + s.after * 2,
            color: theme.soft,
          });
        }
        titles.forEach((title, i) =>
          c.text(
            title,
            PAGE.margin + INSET,
            c.y - s.before - s.size * CAP - i * (s.size + 2),
            s.size,
            {
              bold: true,
              ...(theme.template === "classique" ? {} : { color: theme.primary }),
            },
          ),
        );
        c.y = bottom;
        if (!modern) c.rule();
      },
    };
  };

  /** Sous-total d'une partie : son nom juste avant le montant, comme pour les totaux. */
  const subtotal = (row: TableRow): Piece => ({
    height: t.subtotal,
    draw: () => {
      const total = columns.at(-1);
      const y = c.y - (t.subtotal + t.size * CAP) / 2;
      const amount = bold.widthOfTextAtSize(row.total, t.size);
      const end = RIGHT - INSET - Math.max(amount, total?.width ?? 0) - 12;
      const label = wrap(row.designation, regular, t.size, end - PAGE.margin - INSET);
      c.text(label[0] ?? "", PAGE.margin + INSET, y, t.size, {
        color: COLOR.muted,
        align: "right",
        width: end - PAGE.margin - INSET,
      });
      c.text(row.total, RIGHT - INSET - 120, y, t.size, { bold: true, align: "right", width: 120 });
      c.y -= t.subtotal;
      if (theme.template !== "moderne") c.rule();
    },
  });

  const pieces = o.rows.flatMap((row, i): Piece[] => {
    const own =
      row.kind === "section"
        ? [section(row)]
        : row.kind === "subtotal"
          ? [subtotal(row)]
          : line(row);
    const next = o.rows[i + 1];
    const last = own.at(-1);
    if (last && (next ? next.kind === "subtotal" : o.tail !== undefined)) last.keep = true;
    return own;
  });
  if (o.tail) pieces.push(o.tail);
  // L'en-tête reste avec tout ce qui ne se sépare pas de la première rangée.
  const first = groupAt(pieces, 0);
  c.ensure(t.band + (first.whole ? first.height : (pieces[0]?.height ?? 0)));
  header();
  drawPieces(c, pieces, header);
}

/**
 * Totaux à droite, le dernier montant en grand sur un bandeau ; à gauche, à la même hauteur, ce qui
 * va avec (échéancier, règlement, F-377). Le texte de gauche passe dessous, sur toute la largeur,
 * quand il serait trop à l'étroit.
 */
export function totalsPiece(
  c: Canvas,
  theme: Theme,
  o: { rows: [label: string, value: string][]; title?: string; side?: TextItem[] },
): Piece {
  const { regular, bold } = c.fonts;
  const s = theme.totals;
  const modern = theme.template === "moderne";
  const last = o.rows.length - 1;
  const font = (i: number) => (i === last ? bold : regular);
  const labelSize = (i: number) => (i === last ? s.label : s.size);
  const valueSize = (i: number) => (i === last ? s.last : s.size);
  const values = Math.max(
    ...o.rows.map(([, value], i) => font(i).widthOfTextAtSize(value, valueSize(i))),
  );
  const labels = Math.max(
    ...o.rows.map(([label], i) => font(i).widthOfTextAtSize(label, labelSize(i))),
  );
  const width = Math.min(350, Math.max(230, labels + values + 18 + INSET * 2));
  const left = RIGHT - width;
  const rows = o.rows.map(([label, value], i) => {
    const lines = wrap(label, font(i), labelSize(i), width - values - 12 - INSET * 2);
    const line = labelSize(i) + 2;
    return {
      value,
      lines,
      line,
      height: (i === last ? s.band : s.line) + (lines.length - 1) * line,
    };
  });
  const title = o.title ? 16 : 0;
  const height = 8 + title + rows.reduce((sum, row) => sum + row.height, 0) + 2;

  const sideWidth = CONTENT - width - 22;
  const side = o.side?.length ? textBlock(c.fonts, o.side, sideWidth) : null;
  const beside = side !== null && sideWidth >= 150 && side.height <= Math.max(150, height + 50);
  return {
    height: Math.max(height, beside ? side.height + 6 : 0) + 8,
    draw: () => {
      const top = c.y;
      let y = top - 8;
      if (o.title) {
        y -= 9.5;
        c.text(o.title, left + INSET, y, 9.5, { bold: true });
        y -= title - 9.5;
      }
      rows.forEach((row, i) => {
        const final = i === last;
        if (final) {
          y -= 2;
          c.page.drawRectangle({
            x: left,
            y: y - row.height,
            width,
            height: row.height,
            color: modern ? theme.primary : theme.soft,
          });
        }
        const ink = final && modern ? { color: WHITE } : {};
        const base = y - ((final ? s.band : s.line) + labelSize(i) * CAP) / 2;
        row.lines.forEach((text, n) =>
          c.text(text, left + INSET, base - n * row.line, labelSize(i), { bold: final, ...ink }),
        );
        c.text(row.value, RIGHT - INSET - values, base, valueSize(i), {
          bold: final,
          align: "right",
          width: values,
          ...ink,
        });
        y -= row.height;
      });
      if (beside) c.block(side, PAGE.margin, top - 6);
      c.y = top - Math.max(height, beside ? side.height + 6 : 0) - 8;
      if (side && !beside) {
        for (const item of o.side ?? []) {
          c.y -= item.before ?? 0;
          c.paragraph(item.bullet ? `\u2022 ${item.text}` : item.text, item.size, item);
        }
        c.y -= 8;
      }
    },
  };
}
