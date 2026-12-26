import { type PdfDpgf, type PdfRule, readDpgfPages, rulesOfPath } from "@menao/core";
import type * as PdfJs from "pdfjs-dist";
import { pageTextItems, readPdfPages } from "./pdf-pages";

/** Pages lues au plus : bien au-delà d'un DPGF. */
const MAX_PAGES = 300;
/** Au-delà, ce n'est pas un tableau (un plan très chargé, par exemple). */
const MAX_MS = 25_000;

type Matrix = [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Traits droits dessinés sur une page : bordures du tableau et fonds de cases. */
async function pageRules(page: PdfJs.PDFPageProxy, { OPS }: typeof PdfJs): Promise<PdfRule[]> {
  const viewport = page.getViewport({ scale: 1 });
  const { fnArray, argsArray } = await page.getOperatorList();
  // Repère de la page vue, `y` compté du bas, comme les mots.
  let current = times([1, 0, 0, -1, 0, viewport.height], viewport.transform as Matrix);
  const saved: Matrix[] = [];
  const rules: PdfRule[] = [];
  fnArray.forEach((fn, i) => {
    const args = argsArray[i] as unknown[] | null;
    if (fn === OPS.save) saved.push(current);
    else if (fn === OPS.restore) current = saved.pop() ?? current;
    else if (fn === OPS.transform && args) current = times(current, args as Matrix);
    else if (fn === OPS.paintFormXObjectBegin) {
      saved.push(current);
      if (Array.isArray(args?.[0])) current = times(current, args[0] as Matrix);
    } else if (fn === OPS.paintFormXObjectEnd) current = saved.pop() ?? current;
    // Un tracé qui ne sert qu'à découper (`endPath`) n'est pas dessiné.
    else if (fn === OPS.constructPath && args && args[0] !== OPS.endPath) {
      const data = (args[1] as ArrayLike<number>[] | null)?.[0];
      if (data) rules.push(...rulesOfPath(data, current));
    }
  });
  return rules;
}

/** Mots et traits d'une page. */
export async function pagesOf(page: PdfJs.PDFPageProxy, pdfjs: typeof PdfJs) {
  return { items: await pageTextItems(page), rules: await pageRules(page, pdfjs) };
}

/**
 * DPGF en PDF lu comme un tableau dans le navigateur (F-393, ADR 0562) ; null s'il ne se découpe pas
 * sûrement (document scanné, mise en page inhabituelle) : le document part alors au modèle.
 */
export async function readDpgfTable(file: File): Promise<PdfDpgf | null> {
  const deadline = Date.now() + MAX_MS;
  try {
    const pages = await readPdfPages(file, MAX_PAGES, (page, pdfjs) => {
      if (Date.now() > deadline) throw new Error("trop_long");
      return pagesOf(page, pdfjs);
    });
    return readDpgfPages(pages);
  } catch {
    return null;
  }
}
