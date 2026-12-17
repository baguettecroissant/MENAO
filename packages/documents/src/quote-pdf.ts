/**
 * PDF du devis (F-20) : A4, polices standard (Helvetica), tableau paginé. Le contenu vient de
 * quoteDocumentModel (quote-model.ts) ; seul ce module dépend de pdf-lib.
 */
import { PDFDocument, degrees, rgb } from "pdf-lib";
import { SIGNER_ROLE } from "../../core/src/signature.ts";
import { winAnsi } from "./format.ts";
import {
  COLOR,
  Canvas,
  PAGE,
  embedFonts,
  embedLogo,
  wrap,
  type DocumentAssets,
} from "./pdf-layout.ts";
import {
  documentTheme,
  drawHeader,
  drawParties,
  drawTableHeader,
  rowBackground,
  rowEnd,
  totalBand,
  type Theme,
} from "./pdf-theme.ts";
import { QUOTE_TEXTS as T, quoteDocumentModel, type QuotePdfData } from "./quote-model.ts";

/**
 * Balises lues par le prestataire de signature (F-13) : champs « date » et « signature » du
 * client, dans le cadre « Bon pour accord » du devis envoyé. Écrites en blanc, elles sont
 * retirées du PDF signé. Dimensions en points, vérifiées lors d'un essai réel (ADR 0022).
 */
export const SIGNATURE_TAGS = {
  date: `{{Date;role=${SIGNER_ROLE};type=date;width=90;height=12}}`,
  signature: `{{Signature;role=${SIGNER_ROLE};type=signature;width=200;height=34}}`,
} as const;

// ---------------------------------------------------------------------------
// Dessin (A4, Helvetica)
// ---------------------------------------------------------------------------

// Tableau : désignation, puis colonnes de valeurs alignées à droite (somme = largeur utile).
const DESIGNATION_WIDTH = 235;
const VALUE_COLUMNS = [
  { key: "quantity", width: 45 },
  { key: "unit", width: 45 },
  { key: "unitPrice", width: 70 },
  { key: "vat", width: 45 },
  { key: "total", width: 75 },
] as const;

function tableHeader(c: Canvas, theme: Theme) {
  let x = PAGE.margin + DESIGNATION_WIDTH;
  drawTableHeader(c, theme, [
    { label: winAnsi(T.columns.designation), x: PAGE.margin + 4 },
    ...VALUE_COLUMNS.map((column) => {
      const cell = {
        label: winAnsi(T.columns[column.key]),
        x: x + 4,
        width: column.width - 8,
        align: "right" as const,
      };
      x += column.width;
      return cell;
    }),
  ]);
}

/** Rendu du PDF (A4) : en-tête, client, tableau paginé, totaux, échéancier, mentions, accord. */
export async function renderQuotePdf(
  data: QuotePdfData,
  assets: DocumentAssets = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  await drawQuote(doc, data, assets);
  return doc.save();
}

/**
 * Dessin du devis sur un document pdf-lib, partagé par le PDF et l'aperçu des réglages
 * (quote-preview.ts, lot 116) : l'aperçu est exactement le PDF, au pixel près.
 */
export async function drawQuote(
  doc: PDFDocument,
  data: QuotePdfData,
  assets: DocumentAssets = {},
): Promise<void> {
  const m = quoteDocumentModel(data);
  const theme = documentTheme(data.style);
  doc.setTitle(data.preview || !data.numero ? "Devis (aperçu)" : `Devis ${data.numero}`);
  doc.setAuthor(m.issuerName);
  doc.setCreator("MENAO");
  doc.setProducer("MENAO");
  doc.setLanguage("fr-FR");
  const fonts = await embedFonts(doc);
  const c = new Canvas(doc, fonts);
  const right = PAGE.width - PAGE.margin;

  // En-tête : artisan à gauche, titre et références à droite.
  const logo = await embedLogo(doc, assets.logo);
  drawHeader(c, theme, {
    issuer: { name: m.issuerName, lines: m.issuerLines, logo },
    issuerWidth: 300,
    title: m.title,
    titleSize: 22,
    titleWidth: 200,
    lines: [
      { text: winAnsi(m.numberLine), bold: !data.preview },
      { text: winAnsi(m.dateLine) },
      { text: winAnsi(m.validityLine), muted: true },
    ],
    linesWidth: 220,
  });

  // Client et chantier.
  drawParties(c, theme, {
    clientLabel: winAnsi(T.client),
    siteLabel: winAnsi(T.site),
    clientLines: m.clientLines,
    siteLines: m.siteLines,
  });

  c.paragraph(m.subjectLine, 10, { bold: true });
  if (m.insuranceLine) c.paragraph(m.insuranceLine, 8, { color: COLOR.muted });
  c.paragraph(m.datesLine, 8, { color: COLOR.muted });
  c.y -= 4;

  // Tableau des lignes, paginé (l'en-tête du tableau est répété).
  const t = theme.table;
  tableHeader(c, theme);
  let index = 0;
  for (const row of m.rows) {
    // Lot 111 : titre de partie sur toute la largeur, sous-total en gras, option en gris.
    if (row.kind === "section") {
      if (c.ensure(t.section.before + t.section.after)) tableHeader(c, theme);
      c.y -= t.section.before;
      c.text(row.designation, PAGE.margin + 4, c.y - t.section.offset, t.section.size, {
        bold: true,
        ...(theme.template === "classique" ? {} : { color: theme.primary }),
      });
      c.y -= t.section.after;
      c.rule();
      index = 0;
      continue;
    }
    if (row.kind === "subtotal") {
      if (c.ensure(t.subtotal)) tableHeader(c, theme);
      const y = c.y - t.subtotal + 5;
      c.text(row.designation, PAGE.margin + 4, y, t.size - 0.5, { bold: true, color: COLOR.muted });
      c.text(row.total, right - 125, y, t.size, { bold: true, align: "right", width: 120 });
      c.y -= t.subtotal;
      c.rule();
      continue;
    }
    const option = row.kind === "option";
    const designation = wrap(row.designation, fonts.bold, t.size, DESIGNATION_WIDTH - 8);
    const description = row.description
      ? wrap(row.description, fonts.regular, t.descSize, DESIGNATION_WIDTH - 8)
      : [];
    const height = designation.length * t.line + description.length * t.descLine + t.pad;
    if (c.ensure(height)) tableHeader(c, theme);
    rowBackground(c, theme, index++, height);
    const rowTop = c.y - t.line;
    designation.forEach((line, i) =>
      c.text(line, PAGE.margin + 4, rowTop - i * t.line, t.size, {
        bold: true,
        ...(option ? { color: COLOR.muted } : {}),
      }),
    );
    description.forEach((line, i) =>
      c.text(
        line,
        PAGE.margin + 4,
        rowTop - designation.length * t.line - i * t.descLine + 1,
        t.descSize,
        { color: COLOR.muted },
      ),
    );
    let x = PAGE.margin + DESIGNATION_WIDTH;
    for (const column of VALUE_COLUMNS) {
      c.text(row[column.key], x + 4, rowTop, t.size, { align: "right", width: column.width - 8 });
      x += column.width;
    }
    c.y -= height;
    rowEnd(c, theme);
  }

  // Totaux, alignés à droite.
  c.ensure(m.totals.length * 14 + 12);
  c.y -= 6;
  m.totals.forEach(([label, value], i) => {
    const last = i === m.totals.length - 1;
    c.y -= last ? 16 : 13;
    const ink = last ? totalBand(c, theme, right - 230, 230) : undefined;
    const tone = ink ? { color: ink } : {};
    c.text(winAnsi(label), right - 225, c.y, last ? 10 : 9, { bold: last, ...tone });
    c.text(value, right - 125, c.y, last ? 10 : 9, {
      bold: last,
      align: "right",
      width: 120,
      ...tone,
    });
  });
  c.y -= 14;

  // Échéancier et mentions.
  c.paragraph(winAnsi(T.scheduleTitle), 9.5, { bold: true });
  for (const line of m.scheduleLines) c.paragraph(`• ${line}`, 8.5);
  if (m.scheduleNote) c.paragraph(m.scheduleNote, 8.5);
  if (m.quoteNote) {
    c.y -= 4;
    c.paragraph(m.quoteNote, 8.5);
  }
  if (m.note) {
    c.y -= 4;
    c.paragraph(m.note, 8.5);
  }
  c.y -= 4;
  for (const mention of m.mentions) c.paragraph(mention, 8, { color: COLOR.muted });

  // « Bon pour accord » : date et signature du client, posées par le prestataire (F-13).
  c.ensure(118);
  c.y -= 14;
  const boxTop = c.y;
  c.page.drawRectangle({
    x: right - 250,
    y: boxTop - 100,
    width: 250,
    height: 100,
    borderColor: COLOR.line,
    borderWidth: 1,
  });
  c.text(winAnsi(T.agreement), right - 240, boxTop - 16, 9.5, { bold: true });
  c.text(winAnsi(T.agreementDate), right - 240, boxTop - 32, 8.5, { color: COLOR.muted });
  c.text(winAnsi(T.agreementSignature), right - 240, boxTop - 48, 8.5, { color: COLOR.muted });
  if (!data.preview) {
    const tag = { size: 5, font: fonts.regular, color: rgb(1, 1, 1) };
    c.page.drawText(SIGNATURE_TAGS.date, { x: right - 205, y: boxTop - 32, ...tag });
    c.page.drawText(SIGNATURE_TAGS.signature, { x: right - 240, y: boxTop - 60, ...tag });
  }
  c.y = boxTop - 106;

  // Pied de page et filigrane (aperçu, ou devis confidentiel au nom du client) sur toutes les pages.
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    if (m.confidential) {
      page.drawText(m.confidential, {
        x: PAGE.margin,
        y: 32,
        size: 7,
        font: fonts.bold,
        color: COLOR.muted,
      });
      page.drawText(m.confidential, {
        x: 90,
        y: 230,
        size: 18,
        font: fonts.bold,
        color: theme.primary,
        opacity: 0.06,
        rotate: degrees(40),
      });
    }
    page.drawText(m.footer, {
      x: PAGE.margin,
      y: 22,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
    const label = winAnsi(T.page(i + 1, pages.length));
    page.drawText(label, {
      x: right - fonts.regular.widthOfTextAtSize(label, 7),
      y: 22,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
    if (data.preview) {
      page.drawText(winAnsi(T.watermark), {
        x: 150,
        y: 300,
        size: 96,
        font: fonts.bold,
        color: theme.primary,
        opacity: 0.08,
        rotate: degrees(40),
      });
    }
  });
}
