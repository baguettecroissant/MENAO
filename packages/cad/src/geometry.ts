import type { Box, Matrix, Pt } from "./types";

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** Transformation qui applique `n`, puis `m`. */
export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export const apply = (m: Matrix, p: Pt): Pt => ({
  x: m[0] * p.x + m[2] * p.y + m[4],
  y: m[1] * p.x + m[3] * p.y + m[5],
});

/** Agrandissement moyen d'une transformation. */
export const scaleOf = (m: Matrix) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

export const distance = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

export const finitePt = (p: Pt) => Number.isFinite(p.x) && Number.isFinite(p.y);

/** Points d'un arc : `sweep` signé, un point tous les 7,5° au plus. */
export function arcPoints(center: Pt, radius: number, start: number, sweep: number): Pt[] {
  const n = Math.min(96, Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 24))));
  return Array.from({ length: n + 1 }, (_, i) => {
    const angle = start + (sweep * i) / n;
    return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
  });
}

/** Arc d'un segment bombé (« bulge » : tangente du quart de l'angle, positif à gauche). */
export function bulgeArc(
  a: Pt,
  b: Pt,
  bulge: number,
): { center: Pt; radius: number; start: number; sweep: number } | null {
  const chord = distance(a, b);
  if (!(chord > 0) || Math.abs(bulge) < 1e-6) return null;
  const sweep = 4 * Math.atan(bulge);
  const radius = (chord * (1 + bulge * bulge)) / (4 * Math.abs(bulge));
  const offset = (chord * (1 - bulge * bulge)) / (4 * bulge);
  const center = {
    x: (a.x + b.x) / 2 - ((b.y - a.y) / chord) * offset,
    y: (a.y + b.y) / 2 + ((b.x - a.x) / chord) * offset,
  };
  return { center, radius, start: Math.atan2(a.y - center.y, a.x - center.x), sweep };
}

export const emptyBox = (): Box => ({
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
});

export function extend(box: Box, p: Pt): void {
  if (p.x < box.minX) box.minX = p.x;
  if (p.y < box.minY) box.minY = p.y;
  if (p.x > box.maxX) box.maxX = p.x;
  if (p.y > box.maxY) box.maxY = p.y;
}

export const boxWidth = (b: Box) => b.maxX - b.minX;
export const boxHeight = (b: Box) => b.maxY - b.minY;
export const isBox = (b: Box) => b.maxX >= b.minX && b.maxY >= b.minY;

/** Aire signée d'un polygone (positive dans le sens direct). */
export function signedArea(points: readonly Pt[]): number {
  let twice = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if (q) twice += p.x * q.y - q.x * p.y;
  });
  return twice / 2;
}

export function perimeter(points: readonly Pt[]): number {
  let total = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if (q) total += distance(p, q);
  });
  return total;
}

export function inside(p: Pt, polygon: readonly Pt[]): boolean {
  let odd = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      odd = !odd;
  }
  return odd;
}

/** Distance d'un point à la droite qui passe par a et b. */
export function lineDistance(p: Pt, a: Pt, b: Pt): number {
  const l = distance(a, b);
  return l > 0
    ? Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / l
    : distance(p, a);
}

/** Intersection des droites (a, b) et (c, d) ; null si elles sont presque parallèles. */
export function crossing(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const vx = d.x - c.x;
  const vy = d.y - c.y;
  const det = ux * vy - uy * vx;
  if (Math.abs(det) < 0.05 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) return null;
  const t = ((c.x - a.x) * vy - (c.y - a.y) * vx) / det;
  return { x: a.x + ux * t, y: a.y + uy * t };
}

/** Simplification d'une ligne brisée ouverte (Douglas-Peucker). */
export function simplify(points: readonly Pt[], tolerance: number): Pt[] {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 3) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  for (let range = stack.pop(); range; range = stack.pop()) {
    const [from, to] = range;
    const a = points[from];
    const b = points[to];
    if (!a || !b) continue;
    let far = 0;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const p = points[i];
      if (!p) continue;
      const gap = lineDistance(p, a, b);
      if (gap > far) {
        far = gap;
        at = i;
      }
    }
    if (at > 0 && far > tolerance) {
      keep[at] = 1;
      stack.push([from, at], [at, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplification d'un contour fermé : coupé à ses deux points les plus éloignés. */
export function simplifyRing(points: readonly Pt[], tolerance: number): Pt[] {
  const first = points[0];
  if (!first || points.length < 4) return [...points];
  let at = 0;
  let far = -1;
  points.forEach((p, i) => {
    const d = distance(first, p);
    if (d > far) {
      far = d;
      at = i;
    }
  });
  const one = simplify(points.slice(0, at + 1), tolerance);
  const two = simplify([...points.slice(at), first], tolerance);
  const ring = [...one, ...two.slice(1, -1)];
  // Le point de départ est arbitraire : retiré s'il tombe au milieu d'un côté.
  const a = ring[ring.length - 1];
  const b = ring[1];
  return ring.length > 3 && a && b && lineDistance(first, a, b) <= tolerance ? ring.slice(1) : ring;
}
