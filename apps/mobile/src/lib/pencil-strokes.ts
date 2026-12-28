/**
 * Traits de crayon de l'écran d'analyse (F-05, F-444) : `react-native-svg` ne sait ni mesurer un
 * tracé, ni en donner un point. On les calcule une fois, pour que la mine suive exactement le trait.
 */

export type StrokePoint = { x: number; y: number };
export type Stroke = {
  d: string;
  /** Longueur du tracé, dans son propre repère. */
  length: number;
  /** Point à la part `p` (0 à 1) du tracé. */
  at: (p: number) => StrokePoint;
};

const NUMBER = /-?(?:\d+\.?\d*|\.\d+)/g;
const SAMPLES = 8;

/** Lit un tracé « M x y c … C … » (courbes cubiques seulement) et le mesure. */
export function pencilStroke(d: string): Stroke {
  const points: StrokePoint[] = [];
  let at: StrokePoint = { x: 0, y: 0 };
  for (const [, command = "", values = ""] of d.matchAll(/([MCc])([^MCc]*)/g)) {
    const n = (values.match(NUMBER) ?? []).map(Number);
    if (command === "M") {
      at = { x: n[0] ?? 0, y: n[1] ?? 0 };
      points.push(at);
      continue;
    }
    for (let i = 0; i + 5 < n.length; i += 6) {
      const from = at;
      const base = command === "c" ? from : { x: 0, y: 0 };
      const point = (k: number) => ({
        x: base.x + (n[i + k] ?? 0),
        y: base.y + (n[i + k + 1] ?? 0),
      });
      const [a, b, to] = [point(0), point(2), point(4)];
      for (let s = 1; s <= SAMPLES; s++) {
        const t = s / SAMPLES;
        const u = 1 - t;
        const mix = (axis: "x" | "y") =>
          u ** 3 * from[axis] +
          3 * u * u * t * a[axis] +
          3 * u * t * t * b[axis] +
          t ** 3 * to[axis];
        points.push({ x: mix("x"), y: mix("y") });
      }
      at = to;
    }
  }
  const marks: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    marks.push((marks[i - 1] ?? 0) + (p && q ? Math.hypot(q.x - p.x, q.y - p.y) : 0));
  }
  const length = marks.at(-1) ?? 0;
  return {
    d,
    length,
    at: (p) => {
      const goal = Math.min(1, Math.max(0, p)) * length;
      const i = Math.max(
        1,
        marks.findIndex((mark) => mark >= goal),
      );
      const [a, b] = [points[i - 1] ?? at, points[i] ?? at];
      const [before, after] = [marks[i - 1] ?? 0, marks[i] ?? 0];
      const share = after > before ? Math.max(0, (goal - before) / (after - before)) : 0;
      return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
    },
  };
}

/** Trait sous un mot reconnu (100 × 10). */
export const UNDERLINE = pencilStroke("M1 6C20 3.4 52 7 99 3.6");
/** Coche d'une étape (24 × 22). */
export const TICK = pencilStroke("M3 12.4c2 1.8 3.7 3.8 5.1 6.1C11.3 11.8 15.5 6.6 21 3.2");
/** Une ligne d'une écriture illisible, mot par mot (150 × 26). */
export const SCRIBBLE = [
  "M3.0 16.8c1.4-2.4 2.2-4.8 2.7-6.2c-.7 3.7-2 9-2.7 12.1c.9-4 2.2-9.6 4.6-11.6c2.5-1.3 2.4 5.2-1.1 5.9c1.7.5 3.1-.1 4.2-1.2c1.2-2.6 1.9-5 2.4-6.2c0 2.1-.6 4.5-1 6.4c1-3.4 2.5-6.6 4.1-6.4c1.9.3-.6 6 1.4 6.3c3.6-.8 6.2-3.4 4.8-5.8c-1.4-1.9-4.2.2-3.9 3.3c.3 2.9 3.4 3.4 5.4 1.7c1.2-2.6 1.9-5 2.4-6.2c0 2.1-.6 4.5-1 6.4c1-3.4 2.5-6.6 4.1-6.4c1.9.3-.6 6 1.4 6.3c1.6-3 3.2-8.4 3.8-11.4c-1 3.8-2.9 10.4-.9 11.2c1.4.5 2.6-.7 3.4-1.9",
  "M45.6 16.7c1.2-1.9 2-4.4 2.5-6.3c-.8 3-1.7 6.6.6 6.7c2 0 3.1-3.8 3.7-6.6c-.6 2.7-1.1 6.4 1.3 6.3c3.6-.8 6.2-3.4 4.8-5.8c-1.4-1.9-4.2.2-3.9 3.3c.3 2.9 3.4 3.4 5.4 1.7",
  "M68.5 17.2c1.1-2.6 1.7-5 2.2-6.2c0 2.1-.6 4.5-1 6.4c1-3.4 2.3-6.5 3.7-6.3c1.6.3 0 4-.4 6.2c1-3.2 2.2-6.4 3.7-6.2c1.8.3-.5 5.9 1.4 6.2c1.2-1.9 1.9-4.2 2.4-6c-.8 3-1.6 6.1.6 6.1c1 0 1.7-.7 2.3-1.6c1.2-2.6 1.9-5 2.4-6.2c0 2.1-.6 4.5-1 6.4c1-3.4 2.5-6.6 4.1-6.4c1.9.3-.6 6 1.4 6.3c3.6-.8 6.2-3.4 4.8-5.8c-1.4-1.9-4.2.2-3.9 3.3c.3 2.9 3.4 3.4 5.4 1.7c3.6-2.2 7.4-9.6 6-13c-1.2-2.4-3.9.8-4 6.6c0 5.2 1.7 7.4 4.6 5.6",
  "M113.7 16.6c1.2-2.6 1.9-5 2.4-6.2c0 2.1-.6 4.5-1 6.4c1-3.4 2.5-6.6 4.1-6.4c1.9.3-.6 6 1.4 6.3c4.4.3 5.6-3.4 4.2-5.4c-1.8-2-5.2.7-4.9 3.8c.3 2.6 3.7 2 5.2-3.6c-.6 2.6-.9 5.3 1.5 5c1.6-3 3.2-8.4 3.8-11.4c-1 3.8-2.9 10.4-.9 11.2c1.4.5 2.6-.7 3.4-1.9c1.2-1.9 1.9-4.2 2.4-6c-.8 3-1.6 6.1.6 6.1c1 0 1.7-.7 2.3-1.6",
].map(pencilStroke);
