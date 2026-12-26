import { zlibSync } from "fflate";

import { apply, scaleOf } from "./geometry";
import { CAP_HEIGHT, textLayout } from "./text";
import type { CadShape, Matrix, Pt, Rgb } from "./types";
import type { CadPage } from "./views";

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0) & 0xff);
const n = (value: number) => {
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

/** Couleur assez foncée pour se lire sur du blanc : le jaune ou le cyan d'AutoCAD y disparaît. */
function readable(color: Rgb): Rgb {
  const light = (0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2]) / 255;
  if (light <= 0.5) return color;
  const k = 0.5 / light;
  return [color[0] * k, color[1] * k, color[2] * k];
}

const rgb = (c: Rgb) => c.map((v) => (v / 255).toFixed(3).replace(/\.?0+$/, "") || "0").join(" ");

/** Motif de hachure : teinte claire de sa couleur, pour ne rien cacher du dessin. */
const tint = (c: Rgb): Rgb => {
  const d = readable(c);
  return [d[0] * 0.14 + 219, d[1] * 0.14 + 219, d[2] * 0.14 + 219];
};

const WALL = /mur|cloison|wall|porteur|poteau|beton|structure/i;

function path(points: readonly Pt[], m: Matrix, closed: boolean): string {
  let out = "";
  let last = "";
  for (const point of points) {
    const p = apply(m, point);
    const text = `${n(p.x)} ${n(p.y)}`;
    if (text === last) continue;
    out += `${text} ${out ? "l" : "m"}\n`;
    last = text;
  }
  return out ? out + (closed ? "h\n" : "") : "";
}

function drawLayer(shapes: readonly CadShape[], m: Matrix, out: string[]): void {
  const scale = scaleOf(m);
  let color = "";
  let width = "";
  for (const s of shapes) {
    if (s.kind !== "fill") continue;
    const fill = `${rgb(s.solid ? s.color : tint(s.color))} rg\n`;
    if (fill !== color) out.push((color = fill));
    out.push(s.loops.map((loop) => path(loop, m, true)).join(""), "f*\n");
  }
  color = "";
  for (const s of shapes) {
    if (s.kind !== "line") continue;
    const stroke = `${rgb(readable(s.color))} RG\n`;
    const w = `${s.soft ? 0.2 : WALL.test(s.layer) ? 0.75 : 0.35} w\n`;
    if (stroke !== color) out.push((color = stroke));
    if (w !== width) out.push((width = w));
    const d = path(s.points, m, s.closed);
    if (d) out.push(d, "S\n");
  }
  const turn = Math.atan2(m[1], m[0]);
  color = "";
  out.push("BT\n");
  for (const s of shapes) {
    if (s.kind !== "text") continue;
    const size = (s.height * scale) / CAP_HEIGHT;
    // Texte illisible à cette échelle : il ne ferait qu'une tache.
    if (!(size >= 0.8) || size > 2000) continue;
    const fill = `${rgb(readable(s.color))} rg\n`;
    if (fill !== color) out.push((color = fill));
    const angle = s.angle + turn;
    const cos = Math.cos(angle) * size;
    const sin = Math.sin(angle) * size;
    for (const { line, origin } of textLayout(s)) {
      if (!line) continue;
      const p = apply(m, origin);
      out.push(
        `${n(cos * s.stretch)} ${n(sin * s.stretch)} ${n(-sin)} ${n(cos)} ${n(p.x)} ${n(p.y)} Tm ${pdfText(line)} Tj\n`,
      );
    }
  }
  out.push("ET\n");
}

function pageContent(page: CadPage, footer: string): string {
  const out = ["1 1 1 rg 0 0 ", `${n(page.width)} ${n(page.height)} re f\n1 J 1 j\n`];
  for (const layer of page.layers) {
    out.push("q\n");
    const c = layer.clip;
    if (c)
      out.push(`${n(c.minX)} ${n(c.minY)} ${n(c.maxX - c.minX)} ${n(c.maxY - c.minY)} re W n\n`);
    drawLayer(layer.shapes, layer.matrix, out);
    out.push("Q\n");
  }
  out.push(`BT 0.35 0.38 0.45 rg /F1 8 Tf 24 14 Td ${pdfText(footer)} Tj ET\n`);
  return out.join("");
}

/**
 * PDF des pages. `attachment` (texte ASCII) est écrit au début du fichier, dans un objet à part que
 * les lecteurs de PDF ignorent.
 */
export function writePdf(
  pages: readonly CadPage[],
  options: { attachment: { mark: string; json: string }; footer: (page: CadPage) => string },
): Uint8Array {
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
  const { mark, json } = options.attachment;
  object(4, `<< /Type /EmbeddedFile ${mark} /Length ${json.length} >>`, ascii(json));
  const kids = pages.map((_, i) => `${5 + 2 * i} 0 R`).join(" ");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  object(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  pages.forEach((page, i) => {
    const id = 5 + 2 * i;
    // La police est réglée une fois pour toutes : la taille est portée par la matrice du texte.
    const content = pageContent(page, options.footer(page)).replaceAll("BT\n", "BT /F1 1 Tf\n");
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(page.width)} ${n(page.height)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    const body = zlibSync(ascii(content), { level: 6 });
    object(id + 1, `<< /Filter /FlateDecode /Length ${body.length} >>`, body);
  });
  const count = 5 + 2 * pages.length;
  const xref = size;
  const rows = Array.from(
    { length: count - 1 },
    (_, i) => `${String(offsets[i + 1] ?? 0).padStart(10, "0")} 00000 n \n`,
  ).join("");
  push(
    ascii(
      `xref\n0 ${count}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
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
