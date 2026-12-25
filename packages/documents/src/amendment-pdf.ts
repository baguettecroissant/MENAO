/**
 * PDF de l'avenant (lot 112 F1, F-295, ADR 0488) : A4, polices standard, même mise en page que le
 * devis. Le contenu vient de amendmentDocumentModel (amendment-model.ts) ; seul ce module dépend de
 * pdf-lib. Zone « Bon pour accord » avec les balises de signature du devis (F-13).
 */
import { PDFDocument, rgb } from "pdf-lib";
import {
  AMENDMENT_TEXTS as T,
  amendmentDocumentModel,
  type AmendmentPdfData,
} from "./amendment-model.ts";
import { winAnsi } from "./format.ts";
import { DOCUMENT_BOTTOM, drawAgreement, drawFooters } from "./pdf-ending.ts";
import { COLOR, Canvas, embedFonts, embedLogo, type DocumentAssets } from "./pdf-layout.ts";
import { drawTable, totalsPiece } from "./pdf-table.ts";
import { documentTheme, drawHeader, drawParties, repeatHeader } from "./pdf-theme.ts";
import { QUOTE_TEXTS } from "./quote-model.ts";

const PLUS = rgb(0.06, 0.52, 0.29);
const MOINS = rgb(0.78, 0.16, 0.16);

/** Rendu du PDF (A4) : en-tête, client, lignes ±, totaux, chantier avant et après, accord. */
export async function renderAmendmentPdf(
  data: AmendmentPdfData,
  assets: DocumentAssets = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  await drawAmendment(doc, data, assets);
  return doc.save();
}

/** Dessin de l'avenant sur un document pdf-lib (à part, pour les essais de mise en page). */
export async function drawAmendment(
  doc: PDFDocument,
  data: AmendmentPdfData,
  assets: DocumentAssets = {},
): Promise<void> {
  const m = amendmentDocumentModel(data);
  const theme = documentTheme(data.style);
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
      { text: winAnsi(m.quoteLine) },
      { text: winAnsi(m.dateLine), muted: true },
    ],
    linesWidth: 260,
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

  // Lignes de l'avenant et leur total ; en franchise, pas de colonne TVA.
  const { vat, kind, ...columns } = T.columns;
  drawTable(c, theme, {
    labels: m.vatExempt ? columns : { ...columns, vat },
    tagLabel: kind,
    rows: m.rows.map(({ kind: text, direction, ...row }) => ({
      ...row,
      tag: { text, color: direction === "moins" ? MOINS : PLUS },
    })),
    tail: totalsPiece(c, theme, { rows: m.totals }),
  });

  // Le chantier avant et après, avec l'effet sur le planning et le paiement à sa gauche.
  const contract = totalsPiece(c, theme, {
    title: m.contractTitle,
    rows: m.contract,
    side: [
      ...(m.planningLine ? [{ text: m.planningLine, size: 9, bold: true }] : []),
      { text: m.paymentLine, size: 9, bold: true, before: m.planningLine ? 4 : 0 },
    ],
  });
  c.ensure(contract.height);
  contract.draw();

  drawAgreement(c, { mentions: m.mentions, preview: data.preview });
  drawFooters(doc, fonts, theme, {
    footer: m.footer,
    confidential: m.confidential,
    watermark: data.preview,
  });
}
