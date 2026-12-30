/**
 * PDF d'un courrier (F-489, ADR 0650) : A4, en-tête et couleur des devis de l'entreprise, adresse à
 * droite, à la hauteur de la fenêtre d'une enveloppe, texte aéré, signature qui ne part jamais seule
 * sur une page.
 */
import { PDFDocument } from "pdf-lib";
import { letterModel, type LetterDocument } from "./letter.ts";
import { drawFooters } from "./pdf-ending.ts";
import {
  Canvas,
  COLOR,
  CONTENT,
  embedFonts,
  embedLogo,
  PAGE,
  wrap,
  type DocumentAssets,
} from "./pdf-layout.ts";
import { documentTheme, drawHeader, repeatHeader } from "./pdf-theme.ts";

const SIZE = 10.5;
const LEADING = 15.5;
/** Colonne du destinataire, et haut de la fenêtre d'une enveloppe (50 mm du bord). */
const COLUMN = PAGE.margin + CONTENT * 0.54;
const WINDOW = PAGE.height - 148;
const SIGNATURE_ROOM = 58;

export async function renderLetterPdf(
  data: LetterDocument,
  assets: DocumentAssets = {},
): Promise<Uint8Array> {
  const m = letterModel(data);
  const doc = await PDFDocument.create();
  doc.setTitle(`Courrier : ${m.subject}`);
  doc.setAuthor(m.issuerName);
  doc.setCreator("MENAO");
  doc.setProducer("MENAO");
  doc.setLanguage("fr-FR");
  const fonts = await embedFonts(doc);
  const c = new Canvas(doc, fonts);
  const theme = documentTheme(m.style);
  drawHeader(c, theme, {
    issuer: { name: m.issuerName, parts: m.issuer, logo: await embedLogo(doc, assets.logo) },
    title: "",
    titleSize: 13,
    titleWidth: 0,
    lines: [],
    linesWidth: 0,
  });
  repeatHeader(c, theme, m.issuerName, wrap(m.subject, fonts.regular, 8.5, 240)[0] ?? "");

  const line = (text: string, x: number, bold = false) => {
    c.y -= LEADING;
    c.text(text, x, c.y, SIZE, { bold });
  };
  const width = PAGE.width - PAGE.margin - COLUMN;
  c.y = Math.min(c.y - 6, WINDOW);
  for (const text of wrap(m.recipient, fonts.bold, SIZE, width)) line(text, COLUMN, true);
  for (const text of m.address.flatMap((a) => wrap(a, fonts.regular, SIZE, width))) {
    line(text, COLUMN);
  }
  c.y -= 22;
  for (const text of wrap(m.placeLine, fonts.regular, SIZE, width)) line(text, COLUMN);
  c.y -= 20;
  wrap(`Objet : ${m.subject}`, fonts.bold, SIZE, CONTENT).forEach((t) =>
    line(t, PAGE.margin, true),
  );
  c.y -= 12;

  m.paragraphs.forEach((paragraph, p) => {
    const last = p === m.paragraphs.length - 1;
    const lines = paragraph.split("\n").flatMap((raw) => {
      // Énumération : la suite s'aligne sous le texte, pas sous le tiret.
      const mark = /^[-•]\s+/.exec(raw)?.[0];
      const indent = mark ? 12 : 0;
      return wrap(mark ? raw.slice(mark.length) : raw, fonts.regular, SIZE, CONTENT - indent).map(
        (text, i) => ({ text, indent, mark: mark && i === 0 }),
      );
    });
    lines.forEach(({ text, indent, mark }, i) => {
      // Deux lignes au moins restent ensemble, et les dernières avec la signature.
      const left = lines.length - i;
      const together = last && left <= 2 ? left : left === 2 || i === 0 ? Math.min(left, 2) : 1;
      if (last && i === Math.max(0, lines.length - 2)) c.ensure(left * LEADING + SIGNATURE_ROOM);
      else c.ensure(together * LEADING);
      c.y -= LEADING;
      if (mark) c.text("\u2022", PAGE.margin + 2, c.y, SIZE);
      c.text(text, PAGE.margin + indent, c.y, SIZE);
    });
    c.y -= 9;
  });

  c.y -= 14;
  m.signature.forEach((text, i) => {
    for (const part of wrap(text, i ? fonts.regular : fonts.bold, SIZE, width)) {
      c.y -= LEADING;
      c.text(part, COLUMN, c.y, SIZE, { bold: i === 0, ...(i ? { color: COLOR.muted } : {}) });
    }
  });
  drawFooters(doc, fonts, theme, { footer: m.footer });
  return doc.save();
}
