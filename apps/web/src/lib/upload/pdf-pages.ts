import type * as PdfJs from "pdfjs-dist";
import type { PdfTextItem } from "@menao/core";

/**
 * Pages d'un PDF lues une à une dans le navigateur ; pdf.js n'est chargé qu'ici, au dépôt d'un
 * fichier. Un PDF illisible ou protégé lève une erreur.
 */
export async function readPdfPages<T>(
  file: File,
  maxPages: number,
  read: (page: PdfJs.PDFPageProxy, pdfjs: typeof PdfJs) => Promise<T>,
): Promise<T[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document_ = await task.promise;
  try {
    const pages: T[] = [];
    for (let number = 1; number <= Math.min(document_.numPages, maxPages); number++) {
      const page = await document_.getPage(number);
      pages.push(await read(page, pdfjs));
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/**
 * Morceaux de texte d'une page, tels qu'on la voit (page tournée comprise), `y` compté du bas. Un
 * texte écrit de travers (mention en marge) est laissé de côté.
 */
export async function pageTextItems(page: PdfJs.PDFPageProxy): Promise<PdfTextItem[]> {
  const { height, transform } = page.getViewport({ scale: 1 });
  const [a, b, c, d, e, f] = transform as [number, number, number, number, number, number];
  const { items } = await page.getTextContent();
  return items.flatMap((item) => {
    if (!("str" in item)) return [];
    const [ta, tb, , td, tx, ty] = item.transform as number[] as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    if (Math.abs(b * ta + d * tb) > Math.abs(a * ta + c * tb) * 0.1) return [];
    return [
      {
        str: item.str,
        x: a * tx + c * ty + e,
        y: height - (b * tx + d * ty + f),
        width: item.width,
        height: item.height || Math.abs(td),
      },
    ];
  });
}
