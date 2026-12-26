import { emptyBox, extend } from "./geometry";
import { textCorners } from "./text";
import type { Box, CadShape, Pt } from "./types";

/** Points qui bornent un tracé. */
export const points = (s: CadShape): readonly Pt[] =>
  s.kind === "line" ? s.points : s.kind === "fill" ? s.loops.flat() : textCorners(s);

export function boxOf(shapes: readonly CadShape[]): Box {
  const box = emptyBox();
  for (const s of shapes) for (const p of points(s)) extend(box, p);
  return box;
}
