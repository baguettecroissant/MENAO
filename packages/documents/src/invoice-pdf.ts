/**
 * PDF des factures (F-35) : A4, polices standard, même mise en page que le devis. Le contenu vient
 * de invoiceDocumentModel (invoice-model.ts).
 */
import { PDFDocument } from "pdf-lib";
import { winAnsi } from "./format.ts";
import { INVOICE_TEXTS as T, invoiceDocumentModel, type InvoicePdfData } from "./invoice-model.ts";
import { DOCUMENT_BOTTOM, drawFooters } from "./pdf-ending.ts";
import {
  COLOR,
  Canvas,
  embedFonts,
  embedLogo,
  type DocumentAssets,
  type TextItem,
} from "./pdf-layout.ts";
import { drawTable, totalsPiece } from "./pdf-table.ts";
import { drawSituationDetail, situationDetail } from "./situation-detail.ts";
import { documentTheme, drawHeader, drawParties, repeatHeader } from "./pdf-theme.ts";
import { QUOTE_TEXTS } from "./quote-model.ts";

const EMPTY = { description: null, quantity: "", unit: "", unitPrice: "", vat: "" };

export async function renderInvoicePdf(
  data: InvoicePdfData,
  assets: DocumentAssets = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  await drawInvoice(doc, data, assets);
  return doc.save();
}

/** Dessin de la facture sur un document pdf-lib (à part, pour les essais de mise en page). */
export async function drawInvoice(
  doc: PDFDocument,
  data: InvoicePdfData,
  assets: DocumentAssets = {},
): Promise<void> {
  const m = invoiceDocumentModel(data);
  const theme = documentTheme(data.style);
  doc.setTitle(`Facture ${data.numero}`);
  doc.setAuthor(m.issuerName);
  doc.setCreator("MENAO");
  doc.setProducer("MENAO");
  doc.setLanguage("fr-FR");
  const fonts = await embedFonts(doc);
  const c = new Canvas(doc, fonts);
  c.bottom = DOCUMENT_BOTTOM;
  const title = winAnsi(m.title);
  const number = winAnsi(m.numberLine);
  repeatHeader(c, theme, m.issuerName, `${title} ${number}`);

  // En-tête : artisan à gauche, titre et références à droite.
  const logo = await embedLogo(doc, assets.logo);
  drawHeader(c, theme, {
    issuer: { name: m.issuerName, parts: m.issuerParts, logo },
    title,
    titleSize: 18,
    titleWidth: 260,
    lines: [
      { text: number, bold: true },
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

  c.paragraph(m.subjectLine, 11, { bold: true });
  c.y -= 1;
  if (m.insuranceLine) c.paragraph(m.insuranceLine, 8, { color: COLOR.muted });
  c.y -= 10;

  // Facture libre ou de solde : quantité, prix unitaire et TVA de chaque ligne, comme sur le devis
  // (F-377). Acompte, situation et avoir : une phrase et son montant hors taxe.
  const { vat, ...columns } = QUOTE_TEXTS.columns;
  const side: TextItem[] = [
    ...(m.paymentLine ? [{ text: m.paymentLine, size: 9.5, bold: true }] : []),
    ...(m.transferLine ? [{ text: m.transferLine, size: 9, before: 3 }] : []),
  ];
  drawTable(c, theme, {
    labels: m.table ? (m.vatExempt ? columns : { ...columns, vat }) : T.columns,
    rows: m.table ?? m.rows.map((row) => ({ ...EMPTY, ...row })),
    tail: totalsPiece(c, theme, {
      rows: m.totals.map(([label, value]) => [winAnsi(label), value]),
      side,
    }),
  });
  for (const mention of m.mentions) c.paragraph(mention, 8, { color: COLOR.muted, whole: true });

  // Situation suivie poste par poste (F-416) : son tableau, sur les pages suivantes.
  const detail = situationDetail(data);
  if (detail) drawSituationDetail(c, theme, detail);

  drawFooters(doc, fonts, theme, { footer: m.footer });
}
