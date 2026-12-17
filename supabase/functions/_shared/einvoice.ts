// Lecture des fichiers de facture électronique reçus (lot 119, F-312, ADR 0503) : XML Factur-X
// tiré d'un PDF (pièce jointe embarquée) et PDF lisible rendu pour une facture XML seule.
// Partagé par la réception d'essai (einvoice-receive) et, au lot B, la plateforme agréée.
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFObject,
} from "pdf-lib";
import type { EInvoice } from "../../../packages/core/src/einvoice.ts";

/** Noms de la pièce jointe XML d'un Factur-X (et de ses cousins ZUGFeRD / XRechnung). */
const FACTURX_NAMES = ["factur-x.xml", "zugferd-invoice.xml", "xrechnung.xml", "zugferd.xml"];
/** XML embarqué : 5 Mo au plus, comme le lecteur. */
const MAX_XML_BYTES = 5 * 1024 * 1024;

function pdfText(value: PDFObject | undefined): string | null {
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText();
  return null;
}

function streamBytes(fileSpec: PDFDict): Uint8Array | null {
  const ef = fileSpec.lookupMaybe(PDFName.of("EF"), PDFDict);
  const stream = ef?.lookup(PDFName.of("F")) ?? ef?.lookup(PDFName.of("UF"));
  if (!(stream instanceof PDFRawStream)) return null;
  const bytes = decodePDFRawStream(stream).decode();
  return bytes.length <= MAX_XML_BYTES ? bytes : null;
}

/** Pièces jointes du PDF (arbre EmbeddedFiles, feuilles et nœuds intermédiaires). */
function embeddedFiles(doc: PDFDocument): { name: string; spec: PDFDict }[] {
  const names = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  const root = names?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
  const found: { name: string; spec: PDFDict }[] = [];
  const walk = (node: PDFDict | undefined, depth: number) => {
    if (!node || depth > 8) return;
    const leaves = node.lookupMaybe(PDFName.of("Names"), PDFArray);
    if (leaves) {
      for (let i = 0; i + 1 < leaves.size(); i += 2) {
        const spec = leaves.lookup(i + 1);
        const name = pdfText(leaves.lookup(i));
        if (spec instanceof PDFDict && name) found.push({ name, spec });
      }
    }
    const kids = node.lookupMaybe(PDFName.of("Kids"), PDFArray);
    if (kids) for (let i = 0; i < kids.size(); i++) walk(kids.lookupMaybe(i, PDFDict), depth + 1);
  };
  walk(root, 0);
  return found;
}

/**
 * XML de la facture embarqué dans un PDF Factur-X ; null si le PDF n'en porte pas (simple PDF,
 * non accepté comme facture électronique). Lève si le PDF est illisible ou chiffré.
 */
export async function extractFacturXml(pdf: Uint8Array): Promise<string | null> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false, throwOnInvalidObject: false });
  const files = embeddedFiles(doc);
  const named = (spec: PDFDict, fallback: string) =>
    (pdfText(spec.lookup(PDFName.of("UF"))) ?? pdfText(spec.lookup(PDFName.of("F"))) ?? fallback)
      .trim()
      .toLowerCase();
  const pick =
    files.find(({ name, spec }) => FACTURX_NAMES.includes(named(spec, name))) ??
    files.find(({ name, spec }) => named(spec, name).endsWith(".xml"));
  if (!pick) return null;
  const bytes = streamBytes(pick.spec);
  return bytes ? new TextDecoder("utf-8", { fatal: false }).decode(bytes) : null;
}

// ---------- PDF lisible d'une facture XML seule ----------

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;
const frDate = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "-");

/** Texte affichable avec une police standard (WinAnsi) : le reste devient « ? ». */
function safe(font: PDFFont, text: string): string {
  const normalized = text.replace(/[  ]/g, " ").replace(/\s+/g, " ");
  let out = "";
  for (const char of normalized) {
    try {
      font.encodeText(char);
      out += char;
    } catch {
      out += "?";
    }
  }
  return out;
}

function fit(font: PDFFont, text: string, size: number, width: number): string {
  let value = safe(font, text);
  while (value.length > 1 && font.widthOfTextAtSize(value, size) > width)
    value = value.slice(0, -2) + "…";
  return value;
}

/**
 * PDF A4 lisible d'une facture reçue en XML seul (CII ou UBL) : en-tête, lignes et totaux tels
 * qu'écrits par le fournisseur. Le fichier XML d'origine reste la pièce qui fait foi.
 */
export async function renderEInvoicePdf(invoice: EInvoice): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${invoice.isCreditNote ? "Avoir" : "Facture"} ${invoice.number}`);
  doc.setProducer("MENAO");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.09, 0.15);
  const muted = rgb(0.4, 0.43, 0.5);
  let page = doc.addPage([595.28, 841.89]);
  let y = 790;
  const write = (text: string, x: number, size = 10, font = regular, color = ink, width = 500) => {
    page.drawText(fit(font, text, size, width), { x, y, size, font, color });
  };
  const right = (text: string, xRight: number, size = 10, font = regular) => {
    const value = safe(font, text);
    page.drawText(value, {
      x: xRight - font.widthOfTextAtSize(value, size),
      y,
      size,
      font,
      color: ink,
    });
  };

  write(`${invoice.isCreditNote ? "Avoir" : "Facture"} n° ${invoice.number}`, 48, 18, bold);
  y -= 22;
  write(
    `Émise le ${frDate(invoice.issuedOn)}${invoice.dueOn ? ` · échéance ${frDate(invoice.dueOn)}` : ""}`,
    48,
    10,
    regular,
    muted,
  );
  y -= 30;
  write("Fournisseur", 48, 9, bold, muted);
  write("Client", 320, 9, bold, muted);
  y -= 14;
  write(invoice.seller.name, 48, 11, bold, ink, 250);
  write(invoice.buyer.name ?? "-", 320, 11, bold, ink, 230);
  y -= 14;
  write(invoice.seller.siren ? `SIREN ${invoice.seller.siren}` : "", 48, 9, regular, muted);
  write(invoice.buyer.siren ? `SIREN ${invoice.buyer.siren}` : "", 320, 9, regular, muted);
  y -= 12;
  if (invoice.seller.vatNumber) write(`TVA ${invoice.seller.vatNumber}`, 48, 9, regular, muted);
  y -= 16;
  const refs = [
    invoice.buyerReference && `Référence : ${invoice.buyerReference}`,
    invoice.orderReference && `Commande : ${invoice.orderReference}`,
    invoice.precedingInvoice && `Facture d'origine : ${invoice.precedingInvoice}`,
    invoice.deliveryAddress && `Livraison : ${invoice.deliveryAddress}`,
  ].filter((value): value is string => Boolean(value));
  for (const ref of refs) {
    write(ref, 48, 9, regular, muted);
    y -= 12;
  }
  y -= 14;

  const header = () => {
    write("Désignation", 48, 9, bold, muted);
    right("Qté", 380, 9, bold);
    right("PU HT", 455, 9, bold);
    right("Total HT", 547, 9, bold);
    y -= 6;
    page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 0.5, color: muted });
    y -= 14;
  };
  header();
  for (const line of invoice.lines) {
    if (y < 120) {
      page = doc.addPage([595.28, 841.89]);
      y = 790;
      header();
    }
    write(line.designation, 48, 9, regular, ink, 260);
    if (line.quantityMilli !== null)
      right(
        `${(line.quantityMilli / 1000).toLocaleString("fr-FR")} ${line.unit ?? ""}`.trim(),
        380,
        9,
      );
    if (line.unitPriceHtCents !== null) right(euros(line.unitPriceHtCents), 455, 9);
    if (line.totalHtCents !== null) right(euros(line.totalHtCents), 547, 9);
    y -= 14;
  }
  y -= 10;
  page.drawLine({ start: { x: 330, y }, end: { x: 547, y }, thickness: 0.5, color: muted });
  y -= 16;
  const total = (label: string, cents: number, font = regular) => {
    write(label, 330, 10, font);
    right(euros(cents), 547, 10, font);
    y -= 15;
  };
  total("Total HT", invoice.totalHtCents);
  for (const vat of invoice.vat) {
    total(
      `TVA ${vat.ratePercent ? `${Number(vat.ratePercent).toLocaleString("fr-FR")} %` : ""}`.trim(),
      vat.taxCents,
    );
  }
  if (invoice.vat.length === 0) total("TVA", invoice.totalTvaCents);
  total("Total TTC", invoice.totalTtcCents, bold);
  if (invoice.dueCents !== null && invoice.dueCents !== invoice.totalTtcCents) {
    total("Reste à payer", invoice.dueCents, bold);
  }
  return await doc.save();
}
