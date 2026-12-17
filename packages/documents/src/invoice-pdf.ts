/**
 * PDF des factures (F-35) : A4, polices standard, même mise en page que le devis. Le contenu vient
 * de invoiceDocumentModel (invoice-model.ts).
 */
import { PDFDocument } from "pdf-lib";
import { winAnsi } from "./format.ts";
import { INVOICE_TEXTS as T, invoiceDocumentModel, type InvoicePdfData } from "./invoice-model.ts";
import {
  CONTENT,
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
} from "./pdf-theme.ts";
import { QUOTE_TEXTS } from "./quote-model.ts";

const AMOUNT_WIDTH = 110;
// Bloc des totaux : libellés longs de la facture de solde (« Acompte versé (facture …) »).
const TOTALS_WIDTH = 330;

export async function renderInvoicePdf(
  data: InvoicePdfData,
  assets: DocumentAssets = {},
): Promise<Uint8Array> {
  const m = invoiceDocumentModel(data);
  const theme = documentTheme(data.style);
  const doc = await PDFDocument.create();
  doc.setTitle(`Facture ${data.numero}`);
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
    title: winAnsi(m.title),
    titleSize: 18,
    titleWidth: 260,
    lines: [
      { text: winAnsi(m.numberLine), bold: true },
      { text: winAnsi(m.dateLine) },
      m.quoteLine ? { text: winAnsi(m.quoteLine), muted: true } : null,
    ],
    linesWidth: 220,
  });

  // Client et chantier.
  drawParties(c, theme, {
    clientLabel: winAnsi(QUOTE_TEXTS.client),
    siteLabel: winAnsi(QUOTE_TEXTS.site),
    clientLines: m.clientLines,
    siteLines: m.siteLines,
  });

  c.paragraph(m.subjectLine, 10, { bold: true });
  if (m.insuranceLine) c.paragraph(m.insuranceLine, 8, { color: COLOR.muted });
  c.y -= 4;

  // Désignation et montant hors taxe.
  const t = theme.table;
  drawTableHeader(c, theme, [
    { label: winAnsi(T.columns.designation), x: PAGE.margin + 4 },
    {
      label: winAnsi(T.columns.total),
      x: right - AMOUNT_WIDTH,
      width: AMOUNT_WIDTH - 4,
      align: "right",
    },
  ]);
  m.rows.forEach((row, index) => {
    const lines = wrap(row.designation, fonts.regular, t.size, CONTENT - AMOUNT_WIDTH - 12);
    const height = lines.length * t.line + t.pad;
    c.ensure(height);
    rowBackground(c, theme, index, height);
    const rowTop = c.y - t.line;
    lines.forEach((line, i) => c.text(line, PAGE.margin + 4, rowTop - i * t.line, t.size));
    c.text(row.total, right - AMOUNT_WIDTH, rowTop, t.size, {
      align: "right",
      width: AMOUNT_WIDTH - 4,
    });
    c.y -= height;
    rowEnd(c, theme);
  });

  // Totaux, alignés à droite.
  c.ensure(m.totals.length * 14 + 12);
  c.y -= 6;
  m.totals.forEach(([label, value], i) => {
    const last = i === m.totals.length - 1;
    c.y -= last ? 16 : 13;
    const ink = last ? totalBand(c, theme, right - TOTALS_WIDTH, TOTALS_WIDTH) : undefined;
    const tone = ink ? { color: ink } : {};
    c.text(winAnsi(label), right - TOTALS_WIDTH + 5, c.y, last ? 10 : 9, {
      bold: last,
      ...tone,
    });
    c.text(value, right - 125, c.y, last ? 10 : 9, {
      bold: last,
      align: "right",
      width: 120,
      ...tone,
    });
  });
  c.y -= 14;

  if (m.paymentLine) c.paragraph(m.paymentLine, 9, { bold: true });
  if (m.transferLine) c.paragraph(m.transferLine, 9);
  c.y -= 2;
  for (const mention of m.mentions) c.paragraph(mention, 8, { color: COLOR.muted });

  // Pied de page.
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    page.drawText(m.footer, {
      x: PAGE.margin,
      y: 22,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
    const label = winAnsi(QUOTE_TEXTS.page(i + 1, pages.length));
    page.drawText(label, {
      x: right - fonts.regular.widthOfTextAtSize(label, 7),
      y: 22,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
  });
  return doc.save();
}
