/**
 * PDF du contrat d'abonnement de l'artisan (F-337, ADR 0520) : A4, polices standard, texte lu en base
 * et déjà rempli (subscription-contract.ts), cadre de signature à la fin du contrat, puis annexes.
 * Le contrat fait une quarantaine de pages : la largeur de chaque mot est gardée en mémoire, pour
 * tenir dans le temps de calcul d'une Edge Function.
 */
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { winAnsi } from "./format.ts";
import { COLOR, CONTENT, Canvas, PAGE, embedFonts } from "./pdf-layout.ts";
import { QUOTE_TEXTS } from "./quote-model.ts";
import { SIGNATURE_TAGS } from "./quote-pdf.ts";
import type { ContractBlock, ContractBody } from "./subscription-contract.ts";

const TEXT = 9;
const LEAD = 12;

export type ContractPdfInput = {
  title: string;
  version: string;
  provisional: boolean;
  /** Texte rempli (fillContract). */
  body: ContractBody;
  /** Nom de l'entreprise et du signataire, sous le cadre. */
  company: string;
  signer: string;
  /** Aperçu à lire : pas de balises de signature. */
  preview?: boolean;
};

export async function renderContractPdf(input: ContractPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(winAnsi(input.title));
  doc.setAuthor("MENAO FRANCE");
  doc.setCreator("MENAO");
  doc.setProducer("MENAO");
  doc.setLanguage("fr-FR");
  const fonts = await embedFonts(doc);
  const c = new Canvas(doc, fonts);
  const right = PAGE.width - PAGE.margin;

  // Lignes d'un paragraphe : largeurs des mots mesurées une seule fois, à la taille 1.
  const widths = new Map<PDFFont, Map<string, number>>();
  const measure = (font: PDFFont, word: string) => {
    let known = widths.get(font);
    if (!known) widths.set(font, (known = new Map()));
    let width = known.get(word);
    if (width === undefined) known.set(word, (width = font.widthOfTextAtSize(word, 1)));
    return width;
  };
  const lines = (value: string, font: PDFFont, size: number, width: number): string[] => {
    const max = width / size;
    const space = measure(font, " ");
    const out: string[] = [];
    let current = "";
    let used = 0;
    for (const word of winAnsi(value).split(/[ \n]+/)) {
      if (!word) continue;
      const w = measure(font, word);
      if (current && used + space + w > max) {
        out.push(current);
        current = "";
        used = 0;
      }
      used += current ? space + w : w;
      current = current ? `${current} ${word}` : word;
    }
    if (current) out.push(current);
    return out;
  };
  const write = (
    value: string,
    size: number,
    options: { bold?: boolean; indent?: number; lead?: number; muted?: boolean } = {},
  ) => {
    const indent = options.indent ?? 0;
    const lead = options.lead ?? LEAD;
    const font = options.bold ? fonts.bold : fonts.regular;
    for (const line of lines(value, font, size, CONTENT - indent)) {
      c.ensure(lead);
      c.y -= lead;
      c.text(line, PAGE.margin + indent, c.y, size, {
        bold: options.bold,
        color: options.muted ? COLOR.muted : COLOR.text,
      });
    }
  };

  const row = (b: Extract<ContractBlock, { k: "row" }>) => {
    // Première colonne large, les autres à parts égales.
    const count = b.c.length;
    const first = count > 1 ? CONTENT * (count > 3 ? 0.4 : 0.55) : CONTENT;
    const other = count > 1 ? (CONTENT - first) / (count - 1) : 0;
    const font = b.h ? fonts.bold : fonts.regular;
    const cells = b.c.map((cell, i) => lines(cell, font, 8.5, (i === 0 ? first : other) - 10));
    const height = Math.max(1, ...cells.map((cell) => cell.length)) * 11 + 7;
    c.ensure(height);
    if (b.h) {
      c.page.drawRectangle({
        x: PAGE.margin,
        y: c.y - height,
        width: CONTENT,
        height,
        color: COLOR.soft,
      });
    }
    cells.forEach((cell, i) => {
      const x = PAGE.margin + 5 + (i === 0 ? 0 : first + other * (i - 1));
      cell.forEach((line, n) => c.text(line, x, c.y - 12 - n * 11, 8.5, { bold: b.h === true }));
    });
    c.y -= height;
    c.rule();
  };

  const blocks = (list: readonly ContractBlock[]) => {
    list.forEach((b, i) => {
      const afterRow = list[i - 1]?.k === "row" && b.k !== "row";
      if (afterRow) c.y -= 6;
      switch (b.k) {
        case "h1":
          c.ensure(56);
          c.y -= 12;
          write(b.t, 11, { bold: true, lead: 15 });
          c.y -= 3;
          break;
        case "h2":
          c.ensure(40);
          c.y -= 5;
          write(b.t, 9.5, { bold: true, lead: 13 });
          c.y -= 1;
          break;
        case "li":
          c.ensure(LEAD);
          c.text("\u2022", PAGE.margin + 6, c.y - LEAD, TEXT);
          write(b.t, TEXT, { indent: 18 });
          c.y -= 2;
          break;
        case "p":
          write(b.t, TEXT);
          c.y -= 5;
          break;
        case "row":
          row(b);
      }
    });
  };

  // Titre
  write("MENAO", 15, { bold: true, lead: 18 });
  c.y -= 10;
  write(input.title, 15, { bold: true, lead: 19 });
  c.y -= 2;
  const version = `Version ${input.version}${input.provisional ? ", provisoire" : ""}`;
  write(version, 8.5, { muted: true });
  c.y -= 8;
  c.rule();
  c.y -= 6;

  blocks(input.body.blocks);

  // Signatures : l'artisan signe chez le prestataire, dans ce cadre.
  const height = 104;
  c.ensure(height + 24);
  c.y -= 14;
  const top = c.y;
  const half = (CONTENT - 16) / 2;
  const box = (x: number, title: string, details: string[]) => {
    c.page.drawRectangle({
      x,
      y: top - height,
      width: half,
      height,
      borderColor: COLOR.line,
      borderWidth: 1,
    });
    c.text(winAnsi(title), x + 10, top - 16, 9, { bold: true });
    details.forEach((line, i) =>
      c.text(lines(line, fonts.regular, 8.5, half - 20)[0] ?? "", x + 10, top - 29 - i * 11, 8.5),
    );
  };
  box(PAGE.margin, "LE PROFESSIONNEL", [input.company, input.signer]);
  box(right - half, "LA SOCIÉTÉ MENAO FRANCE", []);
  if (!input.preview) {
    // Balises lues par le prestataire, écrites en blanc (ADR 0022).
    const tag = { size: 6, font: fonts.regular, color: rgb(1, 1, 1) };
    c.page.drawText(SIGNATURE_TAGS.date, { x: PAGE.margin + 10, y: top - 54, ...tag });
    c.page.drawText(SIGNATURE_TAGS.signature, { x: PAGE.margin + 10, y: top - 68, ...tag });
  }
  c.y = top - height;

  for (const annex of input.body.annexes) {
    c.addPage();
    write(annex.title, 13, { bold: true, lead: 18 });
    c.y -= 4;
    c.rule();
    c.y -= 8;
    blocks(annex.blocks);
  }

  // Pied de page
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const style = { y: 22, size: 7, font: fonts.regular, color: COLOR.muted };
    page.drawText(winAnsi(`${input.title} · ${version}`), { x: PAGE.margin, ...style });
    const label = winAnsi(QUOTE_TEXTS.page(i + 1, pages.length));
    page.drawText(label, { x: right - fonts.regular.widthOfTextAtSize(label, 7), ...style });
  });
  return doc.save();
}
