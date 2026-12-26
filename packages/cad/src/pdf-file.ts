import { zlibSync } from "fflate";

/**
 * Fichier PDF écrit sans bibliothèque : pages, police Helvetica, images JPEG. Sert aux dessins
 * AutoCAD (`pdf.ts`) et aux gros plans allégés (`image-pdf.ts`).
 */

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0) & 0xff);
/** Nombre d'un PDF, au centième. */
export const pdfNumber = (value: number) => {
  const text = value.toFixed(2);
  return text.endsWith(".00") ? text.slice(0, -3) : text;
};

/** Caractères de WinAnsi hors du latin de base. */
const WIN_ANSI: Record<string, number> = {
  "€": 0x80,
  "…": 0x85,
  Œ: 0x8c,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  œ: 0x9c,
  "≤": 0x3c,
  "≥": 0x3e,
  "∅": 0xd8,
  "⌀": 0xd8,
};

/** Texte d'un PDF : caractères de la police, parenthèses protégées. */
export function pdfText(text: string): string {
  let out = "";
  for (const char of text) {
    let code = char.charCodeAt(0);
    if (WIN_ANSI[char] !== undefined) code = WIN_ANSI[char];
    else if (code > 255 || (code > 126 && code < 160) || code < 32) {
      const base = char.normalize("NFD").charCodeAt(0);
      code = base >= 32 && base < 127 ? base : 63;
    }
    if (code === 40 || code === 41 || code === 92) out += `\\${String.fromCharCode(code)}`;
    else out += code < 127 ? String.fromCharCode(code) : `\\${code.toString(8).padStart(3, "0")}`;
  }
  return `(${out})`;
}

export type PdfPage = {
  /** Format de la page, en points. */
  width: number;
  height: number;
  /** Dessin de la page ; la police s'appelle /F1, l'image /I1. */
  content: string;
  image?: { bytes: Uint8Array; width: number; height: number };
};

/** Assemble le fichier : catalogue, police, puis chaque page avec son dessin et son image. */
export function pdfFile(
  pages: readonly PdfPage[],
  /** Texte ASCII écrit au début du fichier, dans un objet à part que les lecteurs ignorent. */
  attachment?: { mark: string; json: string },
): Uint8Array<ArrayBuffer> {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (chunk: Uint8Array) => {
    chunks.push(chunk);
    size += chunk.length;
  };
  const object = (id: number, head: string, body?: Uint8Array) => {
    offsets[id] = size;
    push(ascii(`${id} 0 obj\n${head}\n`));
    if (body) {
      push(ascii("stream\n"));
      push(body);
      push(ascii("\nendstream\n"));
    }
    push(ascii("endobj\n"));
  };
  push(ascii("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n"));
  const { mark, json } = attachment ?? { mark: "/MenaoNote", json: " " };
  object(4, `<< /Type /EmbeddedFile ${mark} /Length ${json.length} >>`, ascii(json));
  const kids = pages.map((_, i) => `${5 + 2 * i} 0 R`).join(" ");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  object(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  let next = 5 + 2 * pages.length;
  pages.forEach((page, i) => {
    const id = 5 + 2 * i;
    const image = page.image ? next++ : null;
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfNumber(page.width)} ${pdfNumber(page.height)}] /Resources << /Font << /F1 3 0 R >>${image ? ` /XObject << /I1 ${image} 0 R >>` : ""} >> /Contents ${id + 1} 0 R >>`,
    );
    const body = zlibSync(ascii(page.content), { level: 6 });
    object(id + 1, `<< /Filter /FlateDecode /Length ${body.length} >>`, body);
    if (page.image && image) {
      object(
        image,
        `<< /Type /XObject /Subtype /Image /Width ${page.image.width} /Height ${page.image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.image.bytes.length} >>`,
        page.image.bytes,
      );
    }
  });
  const xref = size;
  const rows = Array.from(
    { length: next - 1 },
    (_, i) => `${String(offsets[i + 1] ?? 0).padStart(10, "0")} 00000 n \n`,
  ).join("");
  push(
    ascii(
      `xref\n0 ${next}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
    ),
  );
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
