import { distance, lineDistance } from "./geometry";
import type { Box, CadArc, CadDrawing, CadShape, Pt } from "./types";

/** Trait qui ferme une pièce, en millimètres. */
export type Barrier = {
  a: Pt;
  b: Pt;
  /** Mur ou objet inconnu, menuiserie, seuil d'une porte, vide refermé entre deux murs. */
  kind: "wall" | "joinery" | "door" | "gap";
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const WALL =
  /mur|cloison|wall|porteur|facade|doublage|poteau|structure|gros.?oeuvre|beton|placo|maconnerie|cloiso|parti(tion|ções)/;
const JOINERY =
  /menuis|fenet|fenetre|\bfen\b|porte(?!ur|e)|baie|window|door|chassis|vitrage|ouverture|ouvrant|huisserie/;
/** Calques qui ne portent jamais un mur : cotes, textes, mobilier, réseaux, revêtements. */
const OTHER =
  /cot(e|es|ation)\b|cotat|\bdim|text|txt|mobil|meub|furn|sanit|elec|plomb|evac|\baxe|grille|carto|hach|hatch|carrel|revet|calep|veget|arbre|equip|amenag|electro|symb|legend|repere|nord|cadre|viewport|defpoints|surf|piece|room|zone|chauff|vmc|clim|eclair|lumin|parquet|sol\b|toit|topo|terrain/;
/** Blocs posés dans une pièce sans la fermer. */
const FURNITURE =
  /\blit|bed|table|chaise|chair|canap|sofa|fauteuil|evier|lavabo|vasque|\bwc|toilet|cuvette|baign|douche|shower|frigo|refrig|\bfour\b|plaque|hotte|lave|meuble|armoire|bureau|voiture|\bcar\b|vehic|arbre|tree|plante|homme|femme|person|prise|\bpc|inter\b|lumin|spot|radiateur|chauffe|tv\b|nord|north|cartouche/;

/** Calques essayés, du plus sûr au plus large. */
export const LAYER_CHOICES = ["walls", "structure", "all"] as const;
export type LayerChoice = (typeof LAYER_CHOICES)[number];

const isWall = (layer: string) => WALL.test(layer) && !/\b(cote|text|hach)/.test(layer);

function keep(shape: CadShape, choice: LayerChoice): Barrier["kind"] | null {
  if (shape.soft) return null;
  const layer = fold(shape.layer);
  const chain = shape.chain.map(fold);
  const block = fold(shape.block);
  if (/defpoints/.test(layer)) return null;
  const wall = isWall(layer) || chain.some(isWall);
  const joinery = JOINERY.test(layer) || chain.some((l) => JOINERY.test(l)) || JOINERY.test(block);
  if (choice === "all") return joinery ? "joinery" : "wall";
  if (FURNITURE.test(block)) return null;
  if (wall) return "wall";
  if (joinery) return "joinery";
  if (choice === "walls") return null;
  return OTHER.test(layer) || chain.some((l) => OTHER.test(l)) ? null : "wall";
}

type Segment = Barrier & { shape: CadShape };

function segmentsOf(
  shapes: readonly CadShape[],
  unit: number,
  box: Box,
  choice: LayerChoice,
): Segment[] {
  const out: Segment[] = [];
  const add = (points: readonly Pt[], closed: boolean, kind: Barrier["kind"], shape: CadShape) => {
    for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
      const p = points[i];
      const q = points[(i + 1) % points.length];
      if (!p || !q) continue;
      const a = { x: p.x * unit, y: p.y * unit };
      const b = { x: q.x * unit, y: q.y * unit };
      if (Math.max(a.x, b.x) < box.minX || Math.min(a.x, b.x) > box.maxX) continue;
      if (Math.max(a.y, b.y) < box.minY || Math.min(a.y, b.y) > box.maxY) continue;
      if (a.x === b.x && a.y === b.y) continue;
      out.push({ a, b, kind, shape });
    }
  };
  for (const shape of shapes) {
    if (shape.kind === "text") continue;
    // Aplat : seulement un mur dessiné en noir plein ; un motif ne ferme rien.
    if (shape.kind === "fill" && (!shape.solid || !isWall(fold(shape.layer)))) continue;
    const kind = keep(shape, choice);
    if (!kind) continue;
    if (shape.kind === "line") add(shape.points, shape.closed, kind, shape);
    else shape.loops.forEach((loop) => add(loop, true, kind, shape));
  }
  return out;
}

const mm = (p: Pt, unit: number): Pt => ({ x: p.x * unit, y: p.y * unit });
const angleBetween = (a: Pt, b: Pt, c: Pt, d: Pt) => {
  const diff =
    Math.abs(Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(d.y - c.y, d.x - c.x)) % Math.PI;
  return Math.min(diff, Math.PI - diff);
};

/** Points proches d'un point, rangés par cases de `size` millimètres. */
class PointIndex<T> {
  private readonly cells = new Map<string, { p: Pt; value: T }[]>();
  constructor(private readonly size: number) {}
  add(p: Pt, value: T): void {
    const key = `${Math.floor(p.x / this.size)},${Math.floor(p.y / this.size)}`;
    const cell = this.cells.get(key);
    if (cell) cell.push({ p, value });
    else this.cells.set(key, [{ p, value }]);
  }
  near(p: Pt, radius: number): T[] {
    const out: T[] = [];
    const reach = Math.ceil(radius / this.size);
    const cx = Math.floor(p.x / this.size);
    const cy = Math.floor(p.y / this.size);
    for (let x = cx - reach; x <= cx + reach; x++) {
      for (let y = cy - reach; y <= cy + reach; y++) {
        for (const item of this.cells.get(`${x},${y}`) ?? []) {
          if (distance(p, item.p) <= radius) out.push(item.value);
        }
      }
    }
    return out;
  }
}

/** Point le plus proche d'un segment. */
export function segmentGap(p: Pt, a: Pt, b: Pt): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l2
    ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2))
    : 0;
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
}

/**
 * Portes : l'arc et le vantail ouvert sont retirés, le seuil (du gond à l'autre montant) ferme la
 * pièce. Sans cela, le débattement serait ôté de la surface.
 */
function closeDoors(
  segments: Segment[],
  arcs: readonly CadArc[],
  unit: number,
  box: Box,
): Barrier[] {
  const doors = arcs.filter((arc) => {
    const r = arc.radius * unit;
    const c = mm(arc.center, unit);
    return (
      r >= 350 && r <= 1500 && c.x > box.minX && c.x < box.maxX && c.y > box.minY && c.y < box.maxY
    );
  });
  if (doors.length === 0) return segments;
  // Recherche limitée au voisinage de chaque porte.
  const cell = 2000;
  const grid = new Map<string, Segment[]>();
  for (const s of segments) {
    if (distance(s.a, s.b) > 40_000) continue;
    const x0 = Math.floor(Math.min(s.a.x, s.b.x) / cell);
    const x1 = Math.floor(Math.max(s.a.x, s.b.x) / cell);
    const y0 = Math.floor(Math.min(s.a.y, s.b.y) / cell);
    const y1 = Math.floor(Math.max(s.a.y, s.b.y) / cell);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const key = `${x},${y}`;
        const list = grid.get(key);
        if (list) list.push(s);
        else grid.set(key, [s]);
      }
    }
  }
  const around = (p: Pt, r: number) => {
    const found = new Set<Segment>();
    for (let x = Math.floor((p.x - r) / cell); x <= Math.floor((p.x + r) / cell); x++) {
      for (let y = Math.floor((p.y - r) / cell); y <= Math.floor((p.y + r) / cell); y++) {
        for (const s of grid.get(`${x},${y}`) ?? []) found.add(s);
      }
    }
    return [...found];
  };
  const removed = new Set<Segment>();
  const added: Barrier[] = [];
  for (const door of doors) {
    const c = mm(door.center, unit);
    const r = door.radius * unit;
    const ends = [mm(door.start, unit), mm(door.end, unit)] as const;
    const near = around(c, r + 300);
    // Vantail : trait qui part du gond, de la longueur de la porte.
    const leaf = (end: Pt) =>
      near.filter(
        (s) =>
          s.shape !== door.shape &&
          distance(s.a, s.b) >= 0.5 * r &&
          distance(s.a, s.b) <= 1.15 * r &&
          angleBetween(s.a, s.b, c, end) < 0.12 &&
          segmentGap(s.a, c, end) <= 110 &&
          segmentGap(s.b, c, end) <= 110,
      );
    const touches = (end: Pt) =>
      near.some((s) => s.shape !== door.shape && segmentGap(end, s.a, s.b) <= 90);
    const leaves = [leaf(ends[0]), leaf(ends[1])] as const;
    const alone = [
      touches(ends[0]) && leaves[0].length === 0,
      touches(ends[1]) && leaves[1].length === 0,
    ];
    let closed: 0 | 1 | null = null;
    if (leaves[0].length > 0 !== leaves[1].length > 0) closed = leaves[0].length > 0 ? 1 : 0;
    else if (alone[0] !== alone[1]) closed = alone[0] ? 0 : 1;
    if (closed === null) continue;
    const open = closed === 0 ? 1 : 0;
    const end = ends[closed];
    const tip = ends[open];
    near.forEach((s) => {
      if (s.shape === door.shape) removed.add(s);
      // Bout du vantail, dessiné en rectangle.
      else if (
        leaves[open].length > 0 &&
        distance(s.a, s.b) <= 110 &&
        distance(s.a, tip) <= 130 &&
        distance(s.b, tip) <= 130
      ) {
        removed.add(s);
      }
    });
    leaves[open].forEach((s) => removed.add(s));
    // Le seuil dépasse un peu de chaque côté : le dormant laisse souvent un jour avec le mur.
    const l = distance(c, end);
    const u = { x: ((end.x - c.x) / l) * 70, y: ((end.y - c.y) / l) * 70 };
    added.push({
      a: { x: c.x - u.x, y: c.y - u.y },
      b: { x: end.x + u.x, y: end.y + u.y },
      kind: "door",
    });
  }
  return [...segments.filter((s) => !removed.has(s)), ...added];
}

type Cap = { mid: Pt; out: Pt; width: number };

/** Bouts de murs : petits côtés entre deux longs traits parallèles, et la direction du vide. */
function wallEnds(barriers: readonly Barrier[]): Cap[] {
  const ends = new PointIndex<{ s: Barrier; other: Pt }>(100);
  for (const s of barriers) {
    if (s.kind === "door") continue;
    ends.add(s.a, { s, other: s.b });
    ends.add(s.b, { s, other: s.a });
  }
  const caps: Cap[] = [];
  for (const s of barriers) {
    const width = distance(s.a, s.b);
    if (s.kind !== "wall" || width < 40 || width > 600) continue;
    const ux = (s.b.x - s.a.x) / width;
    const uy = (s.b.y - s.a.y) / width;
    // Côté du mur à chaque bout : un trait perpendiculaire plus long que l'épaisseur.
    const side = (p: Pt) => {
      const sides = ends
        .near(p, 8)
        .filter((e) => e.s !== s)
        .flatMap((e) => {
          const dx = e.other.x - p.x;
          const dy = e.other.y - p.y;
          const l = Math.hypot(dx, dy);
          const cross = l > 0 ? (ux * dy - uy * dx) / l : 0;
          return l >= Math.max(100, width) && Math.abs(cross) > 0.985 ? [Math.sign(cross)] : [];
        });
      return sides.length === 1 ? (sides[0] ?? 0) : 0;
    };
    const one = side(s.a);
    if (one === 0 || one !== side(s.b)) continue;
    caps.push({
      mid: { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 },
      out: { x: uy * one, y: -ux * one },
      width,
    });
  }
  return caps;
}

const MIN_GAP = 300;
const MAX_GAP = 3200;

/**
 * Vides refermés : une ouverture sans porte dessinée laisse deux pièces communiquer. Un trait relie
 * un bout de mur au bout de mur, ou au mur, qui lui fait face à moins de 3,20 m.
 */
function closeGaps(barriers: readonly Barrier[]): Barrier[] {
  const caps = wallEnds(barriers);
  if (caps.length === 0 || caps.length > 5000) return [];
  const cell = 1000;
  const grid = new Map<string, Barrier[]>();
  for (const s of barriers) {
    const steps = Math.max(1, Math.ceil(distance(s.a, s.b) / (cell / 2)));
    if (steps > 400) continue;
    const seen = new Set<string>();
    for (let i = 0; i <= steps; i++) {
      const x = Math.floor((s.a.x + ((s.b.x - s.a.x) * i) / steps) / cell);
      const y = Math.floor((s.a.y + ((s.b.y - s.a.y) * i) / steps) / cell);
      for (const key of [
        `${x},${y}`,
        `${x + 1},${y}`,
        `${x},${y + 1}`,
        `${x - 1},${y}`,
        `${x},${y - 1}`,
      ]) {
        if (seen.has(key)) continue;
        seen.add(key);
        const list = grid.get(key);
        if (list) list.push(s);
        else grid.set(key, [s]);
      }
    }
  }
  const out: Barrier[] = [];
  const done = new Set<string>();
  // Bout de mur déjà fermé par une porte : son vide n'est pas refermé une seconde fois.
  const thresholds = new PointIndex<true>(500);
  for (const s of barriers) {
    if (s.kind !== "door") continue;
    thresholds.add(s.a, true);
    thresholds.add(s.b, true);
  }
  for (const cap of caps) {
    if (thresholds.near(cap.mid, cap.width / 2 + 150).length) continue;
    // Premier trait rencontré en partant du milieu du bout de mur.
    let hit = Infinity;
    let along = 0;
    const seen = new Set<Barrier>();
    for (let d = 0; d <= MAX_GAP + cell; d += cell / 2) {
      const key = `${Math.floor((cap.mid.x + cap.out.x * d) / cell)},${Math.floor((cap.mid.y + cap.out.y * d) / cell)}`;
      for (const s of grid.get(key) ?? []) {
        if (seen.has(s)) continue;
        seen.add(s);
        const vx = s.b.x - s.a.x;
        const vy = s.b.y - s.a.y;
        const det = cap.out.x * vy - cap.out.y * vx;
        const l = Math.hypot(vx, vy);
        if (Math.abs(det) < 0.05 * l) continue;
        const wx = s.a.x - cap.mid.x;
        const wy = s.a.y - cap.mid.y;
        const t = (wx * vy - wy * vx) / det;
        const u = (wx * cap.out.y - wy * cap.out.x) / det;
        if (t < 20 || u < -0.001 || u > 1.001 || t >= hit) continue;
        hit = t;
        along = Math.abs(det) / l;
      }
    }
    if (hit < MIN_GAP || hit > MAX_GAP || along < 0.95) continue;
    const end = { x: cap.mid.x + cap.out.x * hit, y: cap.mid.y + cap.out.y * hit };
    // Deux bouts de murs face à face donnent le même vide : gardé une fois.
    const middle = `${Math.round((cap.mid.x + end.x) / 60)},${Math.round((cap.mid.y + end.y) / 60)}`;
    if (done.has(middle)) continue;
    done.add(middle);
    out.push({ a: cap.mid, b: end, kind: "gap" });
  }
  return out;
}

/** Traits qui ferment les pièces d'une zone du dessin (`box` en millimètres). */
export function barriersOf(
  drawing: Pick<CadDrawing, "shapes" | "arcs">,
  unit: number,
  box: Box,
  choice: LayerChoice,
): Barrier[] {
  const segments = segmentsOf(drawing.shapes, unit, box, choice);
  if (segments.length === 0) return [];
  const closed = closeDoors(segments, drawing.arcs, unit, box);
  return [...closed.map(({ a, b, kind }) => ({ a, b, kind })), ...closeGaps(closed)];
}

export { angleBetween, lineDistance };
