/**
 * Fin des documents, partagée par le devis, les factures et l'avenant (F-377, ADR 0547) : mentions
 * avec le cadre « Bon pour accord », puis pied de page et filigranes sur toutes les pages.
 */
import { type PDFDocument, degrees, rgb } from "pdf-lib";
import { SIGNER_ROLE } from "../../core/src/signature.ts";
import { winAnsi } from "./format.ts";
import {
  COLOR,
  CONTENT,
  PAGE,
  type Canvas,
  type Fonts,
  type TextItem,
  textBlock,
} from "./pdf-layout.ts";
import type { Theme } from "./pdf-theme.ts";
import { QUOTE_TEXTS as T } from "./quote-model.ts";

/**
 * Balises lues par le prestataire de signature (F-13) : champs « date » et « signature » du
 * client, dans le cadre « Bon pour accord » du devis envoyé. Écrites en blanc, elles sont
 * retirées du PDF signé. Dimensions en points, vérifiées lors d'un essai réel (ADR 0022).
 */
export const SIGNATURE_TAGS = {
  date: `{{Date;role=${SIGNER_ROLE};type=date;width=90;height=12}}`,
  signature: `{{Signature;role=${SIGNER_ROLE};type=signature;width=200;height=34}}`,
} as const;

/** Bas de la zone utile : le texte s'arrête au-dessus des deux lignes du pied de page. */
export const DOCUMENT_BOTTOM = 52;

/** Cadre de signature : les balises y gardent la place vérifiée lors de l'essai réel (ADR 0022). */
const BOX = { width: 250, height: 100 };

/**
 * Notes de l'entreprise et mentions à gauche, « Bon pour accord » à droite : toujours sur la même
 * page. Des notes longues passent au-dessus, sur toute la largeur.
 */
export function drawAgreement(
  c: Canvas,
  o: { notes?: (string | null)[]; mentions: string[]; preview: boolean },
) {
  const right = PAGE.width - PAGE.margin;
  const width = CONTENT - BOX.width - 22;
  const notes = (o.notes ?? []).filter((note) => note !== null);
  const items: TextItem[] = [
    ...notes.map((text, i) => ({ text, size: 8.5, before: i === 0 ? 0 : 3 })),
    ...o.mentions.map((text, i) => ({
      text,
      size: 8,
      color: COLOR.muted,
      before: i > 0 ? 3 : notes.length > 0 ? 6 : 0,
    })),
  ];
  let block = textBlock(c.fonts, items, width);
  if (notes.length > 0 && block.height > 150) {
    for (const note of notes) {
      c.paragraph(note, 8.5, { whole: true });
      c.y -= 4;
    }
    block = textBlock(c.fonts, items.slice(notes.length), width);
  }
  c.ensure(Math.max(BOX.height, block.height) + 12);
  c.y -= 10;
  const boxTop = c.y;
  c.block(block, PAGE.margin, boxTop + 2);
  c.page.drawRectangle({
    x: right - BOX.width,
    y: boxTop - BOX.height,
    width: BOX.width,
    height: BOX.height,
    borderColor: rgb(0.8, 0.83, 0.88),
    borderWidth: 1,
  });
  c.text(winAnsi(T.agreement), right - 240, boxTop - 16, 9.5, { bold: true });
  c.text(winAnsi(T.agreementDate), right - 240, boxTop - 32, 8.5, { color: COLOR.muted });
  c.text(winAnsi(T.agreementSignature), right - 240, boxTop - 48, 8.5, { color: COLOR.muted });
  if (!o.preview) {
    const tag = { size: 5, font: c.fonts.regular, color: rgb(1, 1, 1) };
    c.page.drawText(SIGNATURE_TAGS.date, { x: right - 205, y: boxTop - 32, ...tag });
    c.page.drawText(SIGNATURE_TAGS.signature, { x: right - 240, y: boxTop - 60, ...tag });
  }
  c.y = boxTop - Math.max(BOX.height, block.height) - 6;
}

/**
 * Pied de chaque page, avec le filigrane « Aperçu » ou celui du document confidentiel au nom du
 * client (ADR 0157).
 */
export function drawFooters(
  doc: PDFDocument,
  fonts: Fonts,
  theme: Theme,
  o: { footer: string; confidential?: string | null; watermark?: boolean },
) {
  const pages = doc.getPages();
  const muted = { size: 7, font: fonts.regular, color: COLOR.muted };
  // Un nom long réduit le filigrane, qui sortait de la page (F-377).
  const diagonal = o.confidential ? fonts.bold.widthOfTextAtSize(o.confidential, 18) : 0;
  const size = diagonal > 620 ? (18 * 620) / diagonal : 18;
  pages.forEach((page, i) => {
    if (o.confidential) {
      page.drawText(o.confidential, { x: PAGE.margin, y: 32, ...muted, font: fonts.bold });
      page.drawText(o.confidential, {
        x: 90,
        y: 230,
        size,
        font: fonts.bold,
        color: theme.primary,
        opacity: 0.06,
        rotate: degrees(40),
      });
    }
    page.drawText(o.footer, { x: PAGE.margin, y: 22, ...muted });
    const label = winAnsi(T.page(i + 1, pages.length));
    page.drawText(label, {
      x: PAGE.width - PAGE.margin - fonts.regular.widthOfTextAtSize(label, 7),
      y: 22,
      ...muted,
    });
    if (o.watermark) {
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
