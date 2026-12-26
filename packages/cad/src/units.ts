import { boxHeight, boxWidth, emptyBox, extend, isBox } from "./geometry";
import { roomLabels } from "./labels";
import type { Box, CadDrawing, CadShape } from "./types";

/** Unités de dessin possibles, en millimètres : mm, cm, m, pouce. */
export const UNIT_CANDIDATES = [1, 10, 1000, 25.4] as const;

const median = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
};

export function shapesBox(shapes: readonly CadShape[]): Box {
  const box = emptyBox();
  for (const s of shapes) {
    if (s.kind === "line") s.points.forEach((p) => extend(box, p));
    else if (s.kind === "fill") s.loops.forEach((loop) => loop.forEach((p) => extend(box, p)));
    else extend(box, s.at);
  }
  return box;
}

/**
 * Unité du dessin en millimètres. L'unité annoncée par un fichier est souvent fausse (réglage par
 * défaut d'AutoCAD) : elle ne compte que comme un indice, avec la largeur des portes, la hauteur
 * des textes et l'étendue du dessin.
 */
export function guessUnit(drawing: Pick<CadDrawing, "shapes" | "arcs" | "headerUnitMm">): number {
  const radius = median(drawing.arcs.map((a) => a.radius));
  const labels = roomLabels(drawing.shapes);
  const height = median(
    labels.length
      ? labels.map((l) => l.height)
      : drawing.shapes.flatMap((s) => (s.kind === "text" ? [s.height] : [])),
  );
  const box = shapesBox(drawing.shapes);
  const size = isBox(box) ? Math.max(boxWidth(box), boxHeight(box)) : 0;
  const scores = UNIT_CANDIDATES.map((unit) => {
    let score = drawing.headerUnitMm === unit ? 1.5 : 0;
    if (radius !== null && radius * unit >= 400 && radius * unit <= 1300) score += 3;
    if (height !== null && height * unit >= 50 && height * unit <= 700) score += 1;
    if (size * unit >= 5_000 && size * unit <= 400_000) score += 1;
    // À égalité, le millimètre et le centimètre passent avant le pouce.
    return { unit, score: score - (unit === 25.4 ? 0.5 : 0) };
  });
  return scores.reduce((best, s) => (s.score > best.score ? s : best)).unit;
}

/**
 * Correction de l'unité par les surfaces écrites : le rapport entre surface mesurée et surface
 * écrite vaut 100 si l'unité est dix fois trop grande. Null si les surfaces sont cohérentes.
 */
export function unitFromAreas(
  unit: number,
  pairs: readonly { measuredM2: number; writtenM2: number }[],
): number | null {
  const ratio = median(pairs.map((p) => p.measuredM2 / p.writtenM2));
  if (ratio === null || (ratio > 0.5 && ratio < 2)) return null;
  for (const candidate of UNIT_CANDIDATES) {
    const expected = (unit / candidate) ** 2;
    if (candidate !== unit && Math.abs(ratio / expected - 1) < 0.15) return candidate;
  }
  return null;
}
