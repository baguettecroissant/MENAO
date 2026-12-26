import { docxPages, linesFromItems } from "@menao/core";

/** Pièce écrite d'un appel d'offres (F-391, ADR 0560), lue dans le navigateur. */
export type WrittenDocument =
  | { kind: "pdf" | "docx"; pages: string[] }
  /** `scan` : aucun texte dans le fichier ; `unreadable` : ni PDF ni Word, ou protégé. */
  | { error: "scan" | "unreadable" | "tooLong" };

/** Limites de la base (`artisan_add_tender_document`). */
const MAX_PAGES = 600;
const MAX_CHARS = 2_000_000;
/** Lettres en dessous desquelles un document n'est qu'une suite d'images. */
const MIN_LETTERS = 200;

async function pdfText(file: File): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document_ = await task.promise;
  try {
    const pages: string[] = [];
    for (let number = 1; number <= Math.min(document_.numPages, MAX_PAGES + 1); number++) {
      const page = await document_.getPage(number);
      const { items } = await page.getTextContent();
      pages.push(
        linesFromItems(
          items.flatMap((item) =>
            "str" in item
              ? [
                  {
                    str: item.str,
                    x: Number(item.transform[4]),
                    y: Number(item.transform[5]),
                    width: item.width,
                    height: item.height || Math.abs(Number(item.transform[3])),
                  },
                ]
              : [],
          ),
        ),
      );
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

async function docxText(file: File): Promise<string[]> {
  const { strFromU8, unzipSync } = await import("fflate");
  const wanted = ["word/document.xml", "word/styles.xml", "word/numbering.xml"];
  const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => wanted.includes(entry.name) && entry.originalSize < 60_000_000,
  });
  const read = (name: string) => (parts[name] ? strFromU8(parts[name]) : null);
  return docxPages({
    document: read("word/document.xml") ?? "",
    styles: read("word/styles.xml"),
    numbering: read("word/numbering.xml"),
  });
}

/** Texte d'un PDF ou d'un document Word, page par page. */
export async function readWrittenDocument(file: File): Promise<WrittenDocument> {
  const kind = /\.pdf$/i.test(file.name) || file.type === "application/pdf" ? "pdf" : "docx";
  if (kind === "docx" && !/\.docx$/i.test(file.name)) return { error: "unreadable" };
  let pages: string[];
  try {
    pages = kind === "pdf" ? await pdfText(file) : await docxText(file);
  } catch {
    return { error: "unreadable" };
  }
  // Caractères que la base ne garde pas.
  pages = pages.map((page) => page.replaceAll("\u0000", ""));
  const text = pages.join("");
  if ((text.match(/\p{L}/gu)?.length ?? 0) < MIN_LETTERS) return { error: "scan" };
  if (pages.length > MAX_PAGES || text.length > MAX_CHARS) return { error: "tooLong" };
  return { kind, pages };
}
