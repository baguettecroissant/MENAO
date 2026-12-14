/**
 * Annexe « Information et formulaire de rétractation » ajoutée au PDF du devis signé sur place
 * (lot 111 D, ADR 0484). Contenu : withdrawalModel (withdrawal-model.ts).
 */
import { PDFDocument, rgb } from "pdf-lib";
import { winAnsi } from "./format.ts";
import { QUOTE_TEXTS } from "./quote-model.ts";
import { COLOR, Canvas, PAGE, embedFonts } from "./pdf-layout.ts";
import type { WithdrawalModel } from "./withdrawal-model.ts";

export async function appendWithdrawalAnnex(
  pdf: Uint8Array,
  m: WithdrawalModel,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf);
  const quotePages = doc.getPageCount();
  const fonts = await embedFonts(doc);
  const c = new Canvas(doc, fonts);
  const title = (value: string) => {
    c.ensure(40);
    c.y -= 18;
    c.text(winAnsi(value), PAGE.margin, c.y, 14, { bold: true, color: COLOR.primary });
    c.y -= 10;
    c.rule();
    c.y -= 4;
  };
  title(m.title);
  for (const paragraph of m.info) {
    c.paragraph(winAnsi(paragraph), 10);
    c.y -= 6;
  }
  c.y -= 10;
  title(m.formTitle);
  c.paragraph(winAnsi(m.formIntro), 9, { color: COLOR.muted });
  c.y -= 8;
  for (const line of m.formLines) {
    c.paragraph(winAnsi(line), 10);
    c.y -= 10;
  }
  // Numérotation reprise sur l'ensemble : le « Page 1 / 1 » du devis devient « Page 1 / 2 ».
  const pages = doc.getPages();
  const right = PAGE.width - PAGE.margin;
  pages.forEach((page, i) => {
    page.drawRectangle({ x: right - 80, y: 17, width: 80, height: 14, color: rgb(1, 1, 1) });
    const label = winAnsi(QUOTE_TEXTS.page(i + 1, pages.length));
    page.drawText(label, {
      x: right - fonts.regular.widthOfTextAtSize(label, 7),
      y: 22,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
    if (i >= quotePages) {
      page.drawText(winAnsi(m.footer), {
        x: PAGE.margin,
        y: 22,
        size: 7,
        font: fonts.regular,
        color: COLOR.muted,
      });
    }
  });
  return doc.save();
}
