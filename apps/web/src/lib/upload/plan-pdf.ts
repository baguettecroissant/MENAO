import {
  lightPageSteps,
  type PageLook,
  PLAN_VIEW_SIDE,
  suggestPlanPages,
  TRACE_MAX_PIXELS,
} from "@menao/core";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

/**
 * PDF de plans ouverts dans le navigateur (F-411, ADR 0580) : compter les pages, montrer leurs
 * vignettes, et réécrire un fichier trop lourd en gardant une image nette et le texte de chaque
 * page. pdf.js n'est chargé qu'au dépôt d'un PDF.
 */

type OpenPdf = { doc: PDFDocumentProxy; close: () => Promise<void> };

/** Ouvre un PDF : un fichier choisi, ou l'adresse signée d'un plan déjà déposé. */
export async function openPdf(source: File | string): Promise<OpenPdf> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdfjs.getDocument(
    typeof source === "string"
      ? { url: source }
      : { data: new Uint8Array(await source.arrayBuffer()) },
  );
  const doc = await task.promise;
  return { doc, close: () => task.destroy() };
}

/** Ce que MENAO sait d'un PDF dès son dépôt. */
export type PlanPdfInfo = {
  pageCount: number;
  /** Pages gardées d'office, numéros à partir de 1 (toutes, sauf dans un gros dossier). */
  kept: number[];
  /** Choix de MENAO ; faux dès que l'artisan a choisi lui-même. */
  suggested: boolean;
  /** Aucun texte dans le fichier : un scan, dont MENAO ne lit que l'image. */
  scanned: boolean;
};

/** Pages d'un PDF et celles à garder ; null s'il ne s'ouvre pas (abîmé, protégé). */
export async function readPlanPdf(file: File): Promise<PlanPdfInfo | null> {
  try {
    const { doc, close } = await openPdf(file);
    try {
      const pageCount = doc.numPages;
      const looks: PageLook[] = [];
      for (let number = 1; number <= pageCount; number++) {
        const page = await doc.getPage(number);
        const { width, height } = page.getViewport({ scale: 1 });
        const { items } = await page.getTextContent();
        const chars = items.reduce((sum, item) => sum + ("str" in item ? item.str.length : 0), 0);
        looks.push({ width, height, chars });
        page.cleanup();
      }
      const scanned = looks.every((look) => look.chars === 0);
      return { pageCount, kept: suggestPlanPages(looks), suggested: true, scanned };
    } finally {
      await close();
    }
  } catch {
    return null;
  }
}

/** Textes et taille (en points) d'une page d'un plan déposé ; null si le PDF ne s'ouvre pas. */
export async function readPageText(url: string, number: number) {
  try {
    const { doc, close } = await openPdf(url);
    try {
      const page = await doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      const texts = items.flatMap((item) => ("str" in item && item.str.trim() ? [item.str] : []));
      return { texts, width, height };
    } finally {
      await close();
    }
  } catch {
    return null;
  }
}

/** PDF protégé par un mot de passe : personne ne peut le lire, MENAO non plus. */
export async function isLockedPdf(file: File): Promise<boolean> {
  try {
    await (await openPdf(file)).close();
    return false;
  } catch (error) {
    return error instanceof Error && error.name === "PasswordException";
  }
}

const jpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/** Au-delà de 4 096 × 4 096 points, l'iPhone rend une image vide. */
export const MAX_CANVAS_PIXELS = 4096 * 4096;

/** Rend la mémoire d'une image dès qu'elle a servi : l'iPhone n'en permet que quelques-unes. */
export function release(...canvases: (HTMLCanvasElement | null)[]) {
  for (const canvas of canvases) {
    if (canvas) canvas.width = canvas.height = 0;
  }
}

/** Copie réduite d'une image, sur fond blanc. */
export function reduced(source: HTMLCanvasElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

/** Page dessinée à l'échelle demandée. */
export async function drawPage(page: PDFPageProxy, scale: number): Promise<HTMLCanvasElement> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/** Échelle de l'image d'une page que le modèle lit sans la réduire (ADR 0326). */
export function viewScale(page: PDFPageProxy): number {
  const { width, height } = page.getViewport({ scale: 1 });
  return Math.min(
    PLAN_VIEW_SIDE / Math.max(width, height),
    Math.sqrt(TRACE_MAX_PIXELS / (width * height)),
  );
}

/** Échelle de la première image à essayer pour une page réécrite. */
export function lightScale(page: PDFPageProxy, budget: number): number {
  const { width, height } = page.getViewport({ scale: 1 });
  return (lightPageSteps(budget)[0]?.side ?? PLAN_VIEW_SIDE) / Math.max(width, height);
}

/** Page réécrite : son image, aussi nette que son poids le permet, et son texte à sa place. */
export async function lightPage(page: PDFPageProxy, drawn: HTMLCanvasElement, budget: number) {
  const { Util } = await import("pdfjs-dist");
  const viewport = page.getViewport({ scale: 1 });
  let best: { blob: Blob; width: number; height: number } | null = null;
  let canvas = drawn;
  for (const { side, quality } of lightPageSteps(budget)) {
    const ratio = Math.min(1, side / Math.max(drawn.width, drawn.height));
    if (Math.round(drawn.width * ratio) !== canvas.width) {
      if (canvas !== drawn) release(canvas);
      canvas = reduced(drawn, drawn.width * ratio, drawn.height * ratio);
    }
    const blob = await jpeg(canvas, quality);
    if (!blob) continue;
    best = { blob, width: canvas.width, height: canvas.height };
    if (blob.size <= budget) break;
  }
  if (canvas !== drawn) release(canvas);
  if (!best) return null;
  const { items } = await page.getTextContent();
  return {
    width: viewport.width,
    height: viewport.height,
    image: {
      bytes: new Uint8Array(await best.blob.arrayBuffer()),
      width: best.width,
      height: best.height,
    },
    texts: items.flatMap((item) =>
      "str" in item && item.str.trim()
        ? [
            {
              text: item.str,
              matrix: Util.transform(viewport.transform, item.transform) as [
                number,
                number,
                number,
                number,
                number,
                number,
              ],
            },
          ]
        : [],
    ),
  };
}
