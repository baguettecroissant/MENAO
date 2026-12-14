/**
 * Annexe « Information et formulaire de rétractation » ajoutée au PDF du devis signé sur place
 * (lot 111 D, ADR 0484). Contenu : withdrawalModel (withdrawal-model.ts).
 */
import { PDFDocument } from "pdf-lib";
import { winAnsi } from "./format.ts";
import { COLOR, Canvas, PAGE, embedFonts } from "./pdf-layout.ts";
import type { WithdrawalModel } from "./withdrawal-model.ts";

export async function appendWithdrawalAnnex(
  pdf: Uint8Array,
  m: WithdrawalModel,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf);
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
  return doc.save();
}
