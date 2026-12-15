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
  drawIssuer,
  embedFonts,
  embedLogo,
  wrap,
  type DocumentAssets,
} from "./pdf-layout.ts";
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

function tableHeader(c: Canvas) {
  c.ensure(22);
  c.y -= 18;
  c.page.drawRectangle({
    x: PAGE.margin,
    y: c.y - 5,
    width: CONTENT,
    height: 18,
    color: COLOR.soft,
  });
  const head = { bold: true, color: COLOR.muted };
  c.text(winAnsi(T.columns.kind), PAGE.margin + 4, c.y, 8, head);
  c.text(winAnsi(T.columns.designation), PAGE.margin + KIND_WIDTH + 4, c.y, 8, head);
  let x = PAGE.margin + KIND_WIDTH + DESIGNATION_WIDTH;
  for (const column of VALUE_COLUMNS) {
    c.text(winAnsi(T.columns[column.key]), x + 4, c.y, 8, {
      ...head,
      align: "right",
      width: column.width - 8,
    });
    x += column.width;
  }
  c.y -= 8;
}

/** Lignes « libellé · montant » alignées à droite ; la dernière en gras sur fond clair. */
function amountsBlock(c: Canvas, rows: [string, string][]) {
  const right = PAGE.width - PAGE.margin;
  c.ensure(rows.length * 14 + 12);
  c.y -= 6;
  rows.forEach(([label, value], i) => {
    const last = i === rows.length - 1;
    c.y -= last ? 16 : 13;
    if (last) {
      c.page.drawRectangle({
        x: right - 260,
        y: c.y - 5,
        width: 260,
        height: 18,
        color: COLOR.soft,
      });
    }
    c.text(winAnsi(label), right - 255, c.y, last ? 10 : 9, { bold: last });
    c.text(value, right - 125, c.y, last ? 10 : 9, { bold: last, align: "right", width: 120 });
  });
  c.y -= 14;
}

/** Rendu du PDF (A4) : en-tête, client, lignes ±, totaux, chantier avant et après, accord. */
export async function renderAmendmentPdf(
  data: AmendmentPdfData,
  assets: DocumentAssets = {},
): Promise<Uint8Array> {
  const m = amendmentDocumentModel(data);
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
  const top = c.y;
  const logo = await embedLogo(doc, assets.logo);
  const left = drawIssuer(c, top, { name: m.issuerName, lines: m.issuerLines, logo }, 280);
  c.text(m.title, right - 200, top - 18, 22, {
    bold: true,
    color: COLOR.primary,
    align: "right",
    width: 200,
  });
  c.text(winAnsi(m.numberLine), right - 230, top - 34, 9, {
    bold: !data.preview,
    align: "right",
    width: 230,
  });
  c.text(winAnsi(m.quoteLine), right - 230, top - 46, 9, { align: "right", width: 230 });
  c.text(winAnsi(m.dateLine), right - 230, top - 58, 9, {
    color: COLOR.muted,
    align: "right",
    width: 230,
  });
  c.y = Math.min(left, top - 58) - 18;

  // Client et chantier.
  const boxLines = Math.max(m.clientLines.length, m.siteLines.length + 1);
  const boxHeight = 22 + boxLines * 11;
  c.page.drawRectangle({
    x: PAGE.margin,
    y: c.y - boxHeight,
    width: CONTENT,
    height: boxHeight,
    color: COLOR.soft,
  });
  const colX = PAGE.margin + CONTENT / 2 + 8;
  c.text(winAnsi(QUOTE_TEXTS.client), PAGE.margin + 10, c.y - 14, 8, {
    bold: true,
    color: COLOR.muted,
  });
  c.text(winAnsi(QUOTE_TEXTS.site), colX, c.y - 14, 8, { bold: true, color: COLOR.muted });
  m.clientLines.forEach((line, i) =>
    c.text(line, PAGE.margin + 10, c.y - 27 - i * 11, 9, { bold: i === 0 }),
  );
  m.siteLines.forEach((line, i) => c.text(line, colX, c.y - 27 - i * 11, 9));
  c.y -= boxHeight + 6;

  c.paragraph(m.subjectLine, 10, { bold: true });
  if (m.insuranceLine) c.paragraph(m.insuranceLine, 8, { color: COLOR.muted });
  c.y -= 4;

  // Lignes de l'avenant, paginées (l'en-tête du tableau est répété).
  tableHeader(c);
  for (const row of m.rows) {
    const designation = wrap(row.designation, fonts.bold, 9, DESIGNATION_WIDTH - 8);
    const description = row.description
      ? wrap(row.description, fonts.regular, 7.5, DESIGNATION_WIDTH - 8)
      : [];
    const height = designation.length * 11 + description.length * 9.5 + 8;
    if (c.ensure(height)) tableHeader(c);
    const rowTop = c.y - 11;
    c.text(row.kind, PAGE.margin + 4, rowTop, 7.5, {
      bold: true,
      color: row.direction === "moins" ? MOINS : PLUS,
    });
    const textX = PAGE.margin + KIND_WIDTH + 4;
    designation.forEach((line, i) => c.text(line, textX, rowTop - i * 11, 9, { bold: true }));
    description.forEach((line, i) =>
      c.text(line, textX, rowTop - designation.length * 11 - i * 9.5 + 1, 7.5, {
        color: COLOR.muted,
      }),
    );
    let x = PAGE.margin + KIND_WIDTH + DESIGNATION_WIDTH;
    for (const column of VALUE_COLUMNS) {
      c.text(row[column.key], x + 4, rowTop, 9, { align: "right", width: column.width - 8 });
      x += column.width;
    }
    c.y -= height;
    c.rule();
  }

  // Totaux de l'avenant, puis le chantier avant et après.
  amountsBlock(c, m.totals);
  c.ensure(m.contract.length * 14 + 40);
  c.paragraph(m.contractTitle, 9.5, { bold: true });
  amountsBlock(c, m.contract);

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
        color: COLOR.primary,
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
        color: COLOR.primary,
        opacity: 0.08,
        rotate: degrees(40),
      });
    }
  });

  return doc.save();
}
