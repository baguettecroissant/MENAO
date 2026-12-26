import type { CadText, Pt } from "./types";

/** Chasses d'Helvetica (millièmes de corps) pour les caractères 32 à 126. */
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

/** Une majuscule d'Helvetica fait 0,718 fois le corps ; AutoCAD donne la hauteur des majuscules. */
export const CAP_HEIGHT = 0.718;
/** Interligne d'AutoCAD : 5/3 de la hauteur des majuscules. */
export const LINE_STEP = 5 / 3;

/** Largeur d'un texte pour une hauteur de majuscules de 1. */
export function textWidth(text: string): number {
  let total = 0;
  for (const char of text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")) {
    total += WIDTHS[char.charCodeAt(0) - 32] ?? (char === "²" || char === "°" ? 333 : 600);
  }
  return total / 1000 / CAP_HEIGHT;
}

/** Début de chaque ligne sur sa ligne de base, et largeur, dans le repère du dessin. */
export function textLayout(t: CadText): { line: string; origin: Pt; width: number }[] {
  const cos = Math.cos(t.angle);
  const sin = Math.sin(t.angle);
  const block = t.height * (1 + LINE_STEP * (t.lines.length - 1));
  // Première ligne de base sous le point d'ancrage (vers le bas : négatif).
  const top =
    t.alignY === "base"
      ? 0
      : t.alignY === 0
        ? -t.height
        : t.alignY === 1
          ? block - t.height
          : block / 2 - t.height;
  return t.lines.map((line, i) => {
    const width = textWidth(line) * t.height * t.stretch;
    const x = -width * t.alignX;
    const y = top - i * LINE_STEP * t.height;
    return {
      line,
      width,
      origin: { x: t.at.x + x * cos - y * sin, y: t.at.y + x * sin + y * cos },
    };
  });
}

/** Coins du rectangle qui contient le texte. */
export function textCorners(t: CadText): Pt[] {
  const cos = Math.cos(t.angle);
  const sin = Math.sin(t.angle);
  return textLayout(t).flatMap(({ origin, width }) => [
    origin,
    { x: origin.x + width * cos, y: origin.y + width * sin },
    { x: origin.x - t.height * sin, y: origin.y + t.height * cos },
    {
      x: origin.x + width * cos - t.height * sin,
      y: origin.y + width * sin + t.height * cos,
    },
  ]);
}

/** Centre du texte. */
export function textCenter(t: CadText): Pt {
  const corners = textCorners(t);
  const sum = corners.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / corners.length, y: sum.y / corners.length };
}
