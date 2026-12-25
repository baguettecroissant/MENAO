/**
 * PDF du devis (F-20) : A4, polices standard (Helvetica), tableau paginé. Le contenu vient de
 * quoteDocumentModel (quote-model.ts) ; seuls les modules `*-pdf.ts` dépendent de pdf-lib.
 */
import { PDFDocument } from "pdf-lib";
import { winAnsi } from "./format.ts";
import { DOCUMENT_BOTTOM, drawAgreement, drawFooters } from "./pdf-ending.ts";
import { COLOR, Canvas, embedFonts, embedLogo, type DocumentAssets } from "./pdf-layout.ts";
import { drawTable, totalsPiece } from "./pdf-table.ts";
import { documentTheme, drawHeader, drawParties, repeatHeader } from "./pdf-theme.ts";
import { QUOTE_TEXTS as T, quoteDocumentModel, type QuotePdfData } from "./quote-model.ts";

export { SIGNATURE_TAGS } from "./pdf-ending.ts";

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
  c.bottom = DOCUMENT_BOTTOM;
  const number = winAnsi(m.numberLine);
  repeatHeader(c, theme, m.issuerName, `${m.title} ${data.preview ? "· " : ""}${number}`);

  // En-tête : artisan à gauche, titre et références à droite.
  const logo = await embedLogo(doc, assets.logo);
  drawHeader(c, theme, {
    issuer: { name: m.issuerName, parts: m.issuerParts, logo },
    title: m.title,
    titleSize: 22,
    titleWidth: 200,
    lines: [
      { text: number, bold: !data.preview },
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

  c.paragraph(m.subjectLine, 11, { bold: true });
  c.y -= 1;
  if (m.insuranceLine) c.paragraph(m.insuranceLine, 8, { color: COLOR.muted });
  c.paragraph(m.datesLine, 8, { color: COLOR.muted });
  c.y -= 10;

  // Lignes, puis totaux avec l'échéancier à leur gauche. En franchise, pas de colonne TVA.
  const { vat, ...columns } = T.columns;
  drawTable(c, theme, {
    labels: m.vatExempt ? columns : { ...columns, vat },
    rows: m.rows,
    tail: totalsPiece(c, theme, {
      rows: m.totals.map(([label, value]) => [winAnsi(label), value]),
      side: [
        { text: winAnsi(T.scheduleTitle), size: 9.5, bold: true },
        ...m.scheduleLines.map((text) => ({ text, size: 8.5, bullet: true, before: 1.5 })),
        ...(m.scheduleNote ? [{ text: m.scheduleNote, size: 8.5, before: 1.5 }] : []),
      ],
    }),
  });

  drawAgreement(c, {
    notes: [m.quoteNote, m.note],
    mentions: m.mentions,
    preview: data.preview,
  });
  drawFooters(doc, fonts, theme, {
    footer: m.footer,
    confidential: m.confidential,
    watermark: data.preview,
  });
}
