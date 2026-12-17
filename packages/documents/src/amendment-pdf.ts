/**
 * PDF de l'avenant (lot 112 F1, F-295, ADR 0488) : A4, polices standard, même mise en page que le
 * devis. Le contenu vient de amendmentDocumentModel (amendment-model.ts) ; seul ce module dépend de
 * pdf-lib. Zone « Bon pour accord » avec les balises de signature du devis (F-13).
 */
import { PDFDocument, degrees, rgb } from "pdf-lib";
import {
  AMENDMENT_TEXTS as T,
  amendmentDocumentModel,
  type AmendmentPdfData,
} from "./amendment-model.ts";
import { winAnsi } from "./format.ts";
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
  type Theme,
} from "./pdf-theme.ts";
import { QUOTE_TEXTS } from "./quote-model.ts";
import { SIGNATURE_TAGS } from "./quote-pdf.ts";

// Tableau : type, désignation, puis colonnes de valeurs alignées à droite (somme = largeur utile).
const KIND_WIDTH = 62;
const DESIGNATION_WIDTH = CONTENT - KIND_WIDTH - 285;
const VALUE_COLUMNS = [
  { key: "quantity", width: 45 },
  { key: "unit", width: 40 },
  { key: "unitPrice", width: 65 },
  { key: "vat", width: 45 },
  { key: "total", width: 90 },
] as const;
const PLUS = rgb(0.06, 0.52, 0.29);
const MOINS = rgb(0.78, 0.16, 0.16);

function tableHeader(c: Canvas, theme: Theme) {
  let x = PAGE.margin + KIND_WIDTH + DESIGNATION_WIDTH;
  drawTableHeader(c, theme, [
    { label: winAnsi(T.columns.kind), x: PAGE.margin + 4 },
    { label: winAnsi(T.columns.designation), x: PAGE.margin + KIND_WIDTH + 4 },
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

/** Lignes « libellé · montant » alignées à droite ; la dernière en gras sur fond clair. */
function amountsBlock(c: Canvas, theme: Theme, rows: [string, string][]) {
  const right = PAGE.width - PAGE.margin;
  c.ensure(rows.length * 14 + 12);
  c.y -= 6;
  rows.forEach(([label, value], i) => {
    const last = i === rows.length - 1;
    c.y -= last ? 16 : 13;
    const ink = last ? totalBand(c, theme, right - 260, 260) : undefined;
    const tone = ink ? { color: ink } : {};
    c.text(winAnsi(label), right - 255, c.y, last ? 10 : 9, { bold: last, ...tone });
    c.text(value, right - 125, c.y, last ? 10 : 9, {
      bold: last,
      align: "right",
      width: 120,
      ...tone,
    });
  });
  c.y -= 14;
}

/** Rendu du PDF (A4) : en-tête, client, lignes ±, totaux, chantier avant et après, accord. */
export async function renderAmendmentPdf(
  data: AmendmentPdfData,
  assets: DocumentAssets = {},
): Promise<Uint8Array> {
  const m = amendmentDocumentModel(data);
  const theme = documentTheme(data.style);
  const doc = await PDFDocument.create();
  doc.setTitle(
    data.preview || data.number === null
      ? "Avenant (aperçu)"
      : `Avenant n° ${data.number}${data.quote.numero ? ` au devis ${data.quote.numero}` : ""}`,
  );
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
    issuerWidth: 280,
    title: m.title,
    titleSize: 22,
    titleWidth: 200,
    lines: [
      { text: winAnsi(m.numberLine), bold: !data.preview },
      { text: winAnsi(m.quoteLine) },
      { text: winAnsi(m.dateLine), muted: true },
    ],
    linesWidth: 230,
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

  // Lignes de l'avenant, paginées (l'en-tête du tableau est répété).
  const t = theme.table;
  tableHeader(c, theme);
  m.rows.forEach((row, index) => {
    const designation = wrap(row.designation, fonts.bold, t.size, DESIGNATION_WIDTH - 8);
    const description = row.description
      ? wrap(row.description, fonts.regular, t.descSize, DESIGNATION_WIDTH - 8)
      : [];
    const height = designation.length * t.line + description.length * t.descLine + t.pad;
    if (c.ensure(height)) tableHeader(c, theme);
    rowBackground(c, theme, index, height);
    const rowTop = c.y - t.line;
    c.text(row.kind, PAGE.margin + 4, rowTop, 7.5, {
      bold: true,
      color: row.direction === "moins" ? MOINS : PLUS,
    });
    const textX = PAGE.margin + KIND_WIDTH + 4;
    designation.forEach((line, i) =>
      c.text(line, textX, rowTop - i * t.line, t.size, { bold: true }),
    );
    description.forEach((line, i) =>
      c.text(line, textX, rowTop - designation.length * t.line - i * t.descLine + 1, t.descSize, {
        color: COLOR.muted,
      }),
    );
    let x = PAGE.margin + KIND_WIDTH + DESIGNATION_WIDTH;
    for (const column of VALUE_COLUMNS) {
      c.text(row[column.key], x + 4, rowTop, t.size, { align: "right", width: column.width - 8 });
      x += column.width;
    }
    c.y -= height;
    rowEnd(c, theme);
  });

  // Totaux de l'avenant, puis le chantier avant et après.
  amountsBlock(c, theme, m.totals);
  c.ensure(m.contract.length * 14 + 40);
  c.paragraph(m.contractTitle, 9.5, { bold: true });
  amountsBlock(c, theme, m.contract);

  // Planning, paiement et mentions.
  if (m.planningLine) c.paragraph(m.planningLine, 8.5, { bold: true });
  c.paragraph(m.paymentLine, 8.5, { bold: true });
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
  c.text(winAnsi(QUOTE_TEXTS.agreement), right - 240, boxTop - 16, 9.5, { bold: true });
  c.text(winAnsi(QUOTE_TEXTS.agreementDate), right - 240, boxTop - 32, 8.5, {
    color: COLOR.muted,
  });
  c.text(winAnsi(QUOTE_TEXTS.agreementSignature), right - 240, boxTop - 48, 8.5, {
    color: COLOR.muted,
  });
  if (!data.preview) {
    const tag = { size: 5, font: fonts.regular, color: rgb(1, 1, 1) };
    c.page.drawText(SIGNATURE_TAGS.date, { x: right - 205, y: boxTop - 32, ...tag });
    c.page.drawText(SIGNATURE_TAGS.signature, { x: right - 240, y: boxTop - 60, ...tag });
  }
  c.y = boxTop - 106;

  // Pied de page et filigrane (aperçu, ou avenant confidentiel au nom du client).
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
    const label = winAnsi(QUOTE_TEXTS.page(i + 1, pages.length));
    page.drawText(label, {
      x: right - fonts.regular.widthOfTextAtSize(label, 7),
      y: 22,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
    if (data.preview) {
      page.drawText(winAnsi(QUOTE_TEXTS.watermark), {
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

  return doc.save();
}
