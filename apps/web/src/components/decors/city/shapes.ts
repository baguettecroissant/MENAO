import { BufferAttribute, Color, Shape, type BufferGeometry } from "three";

/** Proportions du téléphone : hauteur, rapport largeur sur hauteur, épaisseur. */
export const PHONE = { H: 6.2, ratio: 0.482, depth: 0.36 };

export function roundedRect(w: number, h: number, r: number) {
  const s = new Shape();
  const x = w / 2;
  const y = h / 2;
  const k = r * 0.42;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.bezierCurveTo(x - k, -y, x, -y + k, x, -y + r);
  s.lineTo(x, y - r);
  s.bezierCurveTo(x, y - k, x - k, y, x - r, y);
  s.lineTo(-x + r, y);
  s.bezierCurveTo(-x + k, y, -x, y - k, -x, y - r);
  s.lineTo(-x, -y + r);
  s.bezierCurveTo(-x, -y + k, -x + k, -y, -x + r, -y);
  return s;
}
/** Même donnée « surface » que le décor : occlusion, rugosité, lumière, balancement. */
export function withSurface(g: BufferGeometry, color: string, rough: number, glow = 0) {
  const n = g.attributes.position!.count;
  const c = new Color(color);
  const col = new Float32Array(n * 3);
  const s = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    col.set([c.r, c.g, c.b], i * 3);
    s.set([255, Math.round(rough * 255), Math.round(glow * 255), 0], i * 4);
  }
  g.setAttribute("color", new BufferAttribute(col, 3));
  g.setAttribute("surface", new BufferAttribute(s, 4, true));
  return g;
}
