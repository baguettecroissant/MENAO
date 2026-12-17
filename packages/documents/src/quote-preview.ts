/**
 * Aperçu fidèle du devis (lot 116, F-307, ADR 0499) : le dessin du PDF (drawQuote) est enregistré
 * au lieu d'être écrit, puis affiché en SVG par le site et l'appli. Mêmes positions, mêmes tailles,
 * même découpage du texte (largeurs des polices Helvetica de pdf-lib) : l'aperçu est le PDF.
 */
import {
  PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPageDrawImageOptions,
  type PDFPageDrawLineOptions,
  type PDFPageDrawRectangleOptions,
  type PDFPageDrawTextOptions,
  type Color,
} from "pdf-lib";
import type { QuotePdfData } from "./quote-model.ts";
import { drawQuote, renderQuotePdf } from "./quote-pdf.ts";

export { renderQuotePdf };

export type PreviewOp =
  | {
      kind: "text";
      text: string;
      x: number;
      y: number;
      size: number;
      bold: boolean;
      color: string;
      opacity?: number;
      /** Rotation en degrés, sens trigonométrique (comme dans le PDF). */
      rotate?: number;
    }
  | {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
    }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; width: number; color: string }
  | { kind: "image"; x: number; y: number; width: number; height: number };

/** Une page : coordonnées en points, origine en bas à gauche comme dans le PDF. */
export type PreviewPage = { width: number; height: number; ops: PreviewOp[] };

/** Dimensions du logo (en pixels) : l'aperçu l'affiche à part, depuis son adresse. */
export type PreviewLogo = { width: number; height: number };

const css = (color: Color | undefined, fallback = "#000") => {
  if (!color || !("red" in color)) return fallback;
  const c = (v: number) => Math.round(v * 255);
  return `rgb(${c(color.red)},${c(color.green)},${c(color.blue)})`;
};

class RecordingPage {
  readonly ops: PreviewOp[] = [];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  drawText(text: string, o: PDFPageDrawTextOptions = {}) {
    this.ops.push({
      kind: "text",
      text,
      x: o.x ?? 0,
      y: o.y ?? 0,
      size: o.size ?? 12,
      bold: (o.font as PDFFont | undefined)?.name.includes("Bold") ?? false,
      color: css(o.color),
      ...(o.opacity !== undefined ? { opacity: o.opacity } : {}),
      ...(o.rotate ? { rotate: o.rotate.angle } : {}),
    });
  }

  drawRectangle(o: PDFPageDrawRectangleOptions = {}) {
    this.ops.push({
      kind: "rect",
      x: o.x ?? 0,
      y: o.y ?? 0,
      width: o.width ?? 0,
      height: o.height ?? 0,
      ...(o.color ? { fill: css(o.color) } : {}),
      ...(o.borderColor ? { stroke: css(o.borderColor), strokeWidth: o.borderWidth ?? 1 } : {}),
    });
  }

  drawLine(o: PDFPageDrawLineOptions) {
    this.ops.push({
      kind: "line",
      x1: o.start.x,
      y1: o.start.y,
      x2: o.end.x,
      y2: o.end.y,
      width: o.thickness ?? 1,
      color: css(o.color),
    });
  }

  drawImage(_image: PDFImage, o: PDFPageDrawImageOptions = {}) {
    this.ops.push({
      kind: "image",
      x: o.x ?? 0,
      y: o.y ?? 0,
      width: o.width ?? 0,
      height: o.height ?? 0,
    });
  }
}

/** Le strict nécessaire de PDFDocument pour drawQuote ; les polices viennent d'un vrai document. */
class RecordingDocument {
  readonly pages: RecordingPage[] = [];
  constructor(
    private readonly fonts: PDFDocument,
    private readonly logo: PreviewLogo | null,
  ) {}

  addPage([width, height]: [number, number]) {
    const page = new RecordingPage(width, height);
    this.pages.push(page);
    return page;
  }
  getPages() {
    return this.pages;
  }
  embedFont(name: Parameters<PDFDocument["embedFont"]>[0]) {
    return this.fonts.embedFont(name);
  }
  private image() {
    if (!this.logo) throw new Error("logo absent");
    return { ...this.logo, embed: async () => {} };
  }
  embedPng() {
    return Promise.resolve(this.image());
  }
  embedJpg() {
    return Promise.resolve(this.image());
  }
  setTitle() {}
  setAuthor() {}
  setCreator() {}
  setProducer() {}
  setLanguage() {}
}

/** Pages du devis telles que le PDF les dessine. */
export async function previewQuote(
  data: QuotePdfData,
  logo: PreviewLogo | null = null,
): Promise<PreviewPage[]> {
  const doc = new RecordingDocument(await PDFDocument.create(), logo);
  await drawQuote(doc as unknown as PDFDocument, data, {
    logo: logo ? { bytes: new Uint8Array(), type: "png" } : null,
  });
  return doc.pages.map(({ width, height, ops }) => ({ width, height, ops }));
}
