import { angleBetween, type Barrier, barriersOf, LAYER_CHOICES } from "./barriers";
import {
  boxHeight,
  boxWidth,
  crossing,
  distance,
  inside,
  lineDistance,
  perimeter,
  signedArea,
  simplifyRing,
} from "./geometry";
import type { RoomLabel } from "./labels";
import type { Box, CadDrawing, CadLine, CadRoom, Pt } from "./types";

/** Cases du quadrillage, au plus : 12 millions tiennent dans 25 Mo. */
const MAX_CELLS = 12_000_000;
/** Case la plus fine, et la plus grosse au-delà de laquelle rien n'est mesuré, en millimètres. */
const MIN_CELL = 10;
const MAX_CELL = 45;
/** Écart toléré avec la surface écrite : confirmée sous 3 %, écartée au-delà de 15 %. */
const CONFIRMED = 0.03;
const REJECTED = 0.15;

export type RoomSearch = {
  rooms: CadRoom[];
  /** Pièces fermées dont la surface est écrite : pour vérifier l'unité du dessin. */
  pairs: { measuredM2: number; writtenM2: number }[];
  score: number;
};

type Zone = {
  id: number;
  labels: RoomLabel[];
  cells: number;
  /** La zone communique avec l'extérieur du plan : pièce non fermée. */
  open: boolean;
  gaps: Set<number>;
  /** Première case rencontrée en partant du bas. */
  first: number;
};

class Grid {
  readonly width: number;
  readonly height: number;
  /** 0 : libre, 1 : trait, 2 et plus : vide refermé n° (valeur − 2). */
  readonly walls: Uint16Array;
  readonly zones: Int32Array;

  constructor(
    readonly box: Box,
    readonly cell: number,
  ) {
    this.width = Math.ceil(boxWidth(box) / cell) + 2;
    this.height = Math.ceil(boxHeight(box) / cell) + 2;
    this.walls = new Uint16Array(this.width * this.height);
    this.zones = new Int32Array(this.width * this.height);
  }

  index(p: Pt): number {
    const x = Math.floor((p.x - this.box.minX) / this.cell) + 1;
    const y = Math.floor((p.y - this.box.minY) / this.cell) + 1;
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? -1 : y * this.width + x;
  }

  corner(x: number, y: number): Pt {
    return {
      x: this.box.minX + (x - 1) * this.cell,
      y: this.box.minY + (y - 1) * this.cell,
    };
  }

  draw(a: Pt, b: Pt, value: number): void {
    const steps = Math.max(1, Math.ceil((distance(a, b) / this.cell) * 1.5));
    for (let i = 0; i <= steps; i++) {
      const k = this.index({
        x: a.x + ((b.x - a.x) * i) / steps,
        y: a.y + ((b.y - a.y) * i) / steps,
      });
      if (k >= 0 && this.walls[k] !== 1) this.walls[k] = value;
    }
  }

  /** Traits épaissis d'une case : un jour de dessin de quelques millimètres ne laisse rien fuir. */
  thicken(): void {
    const { walls, width } = this;
    const copy = walls.slice();
    for (let k = width; k < walls.length - width; k++) {
      if (copy[k] !== 1) continue;
      walls[k - 1] = 1;
      walls[k + 1] = 1;
      walls[k - width] = 1;
      walls[k + width] = 1;
    }
  }

  /** Remplit la zone libre qui contient la case `from`. */
  fill(from: number, id: number): Omit<Zone, "labels"> {
    const { walls, zones, width, height } = this;
    const gaps = new Set<number>();
    const stack = [from];
    zones[from] = id;
    let cells = 0;
    let open = false;
    let first = from;
    for (let k = stack.pop(); k !== undefined; k = stack.pop()) {
      cells++;
      if (k < first) first = k;
      const x = k % width;
      const y = (k - x) / width;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        open = true;
        continue;
      }
      for (const n of [k - 1, k + 1, k - width, k + width]) {
        const wall = walls[n] ?? 1;
        if (wall >= 2) gaps.add(wall - 2);
        else if (wall === 0 && zones[n] === 0) {
          zones[n] = id;
          stack.push(n);
        }
      }
    }
    return { id, cells, open, gaps, first };
  }

  /** Case libre la plus proche d'un point, à 25 cm au plus. */
  free(p: Pt): number {
    const reach = Math.ceil(250 / this.cell);
    const center = this.index(p);
    if (center < 0) return -1;
    for (let r = 0; r <= reach; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const k = center + dy * this.width + dx;
          if (this.walls[k] === 0) return k;
        }
      }
    }
    return -1;
  }

  /** Contour extérieur d'une zone, suivi le long des cases, zone à gauche. */
  outline(zone: Zone): Pt[] {
    const { zones, width } = this;
    const has = (x: number, y: number) => zones[y * width + x] === zone.id;
    const x0 = zone.first % width;
    const y0 = (zone.first - x0) / width;
    // Directions : est, nord, ouest, sud.
    const DX = [1, 0, -1, 0];
    const DY = [0, 1, 0, -1];
    // Case devant à gauche et devant à droite, selon la direction, depuis un coin de case.
    const LEFT = [
      [0, 0],
      [-1, 0],
      [-1, -1],
      [0, -1],
    ] as const;
    const RIGHT = [
      [0, -1],
      [0, 0],
      [-1, 0],
      [-1, -1],
    ] as const;
    let x = x0;
    let y = y0;
    let d = 0;
    const out: Pt[] = [];
    const limit = zone.cells * 4 + 8;
    for (let i = 0; i < limit; i++) {
      x += DX[d] ?? 0;
      y += DY[d] ?? 0;
      const left = LEFT[d] ?? LEFT[0];
      const right = RIGHT[d] ?? RIGHT[0];
      let next = d;
      if (!has(x + left[0], y + left[1])) next = (d + 1) % 4;
      else if (has(x + right[0], y + right[1])) next = (d + 3) % 4;
      if (next !== d) out.push(this.corner(x, y));
      d = next;
      if (x === x0 && y === y0 && d === 0) break;
    }
    return out;
  }
}

/** Traits rangés par cases, pour recaler un contour sur les vraies lignes du dessin. */
class BarrierIndex {
  private readonly cells = new Map<string, Barrier[]>();
  constructor(
    barriers: readonly Barrier[],
    private readonly size = 500,
  ) {
    for (const s of barriers) {
      const steps = Math.max(1, Math.ceil(distance(s.a, s.b) / (size / 2)));
      let last = "";
      for (let i = 0; i <= Math.min(steps, 2000); i++) {
        const key = this.key({
          x: s.a.x + ((s.b.x - s.a.x) * i) / steps,
          y: s.a.y + ((s.b.y - s.a.y) * i) / steps,
        });
        if (key === last) continue;
        last = key;
        const list = this.cells.get(key);
        if (list) list.push(s);
        else this.cells.set(key, [s]);
      }
    }
  }
  private key = (p: Pt) => `${Math.floor(p.x / this.size)},${Math.floor(p.y / this.size)}`;

  along(a: Pt, b: Pt): Set<Barrier> {
    const found = new Set<Barrier>();
    const steps = Math.max(1, Math.ceil(distance(a, b) / (this.size / 2)));
    for (let i = 0; i <= steps; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps };
      for (const dx of [-80, 80]) {
        for (const dy of [-80, 80]) {
          for (const s of this.cells.get(this.key({ x: p.x + dx, y: p.y + dy })) ?? [])
            found.add(s);
        }
      }
    }
    return found;
  }
}

type Side = { a: Pt; b: Pt; kind: Barrier["kind"] | null };

/** Côté du contour ramené sur le trait du dessin qui le borde ; sinon décalé d'une case et demie. */
function snapSide(a: Pt, b: Pt, index: BarrierIndex, cell: number): Side {
  const l = distance(a, b);
  const ux = (b.x - a.x) / l;
  const uy = (b.y - a.y) / l;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const tolerance = Math.max(0.05, Math.atan((2.5 * cell) / l));
  let best: { s: Barrier; cost: number } | null = null;
  for (const s of index.along(a, b)) {
    if (angleBetween(a, b, s.a, s.b) > Math.min(0.6, tolerance)) continue;
    const gap = lineDistance(mid, s.a, s.b);
    if (gap > 3.5 * cell) continue;
    // Part du côté longée par le trait.
    const t1 = (s.a.x - a.x) * ux + (s.a.y - a.y) * uy;
    const t2 = (s.b.x - a.x) * ux + (s.b.y - a.y) * uy;
    const overlap = Math.min(l, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2));
    if (overlap < Math.min(0.25 * l, 400)) continue;
    // Contour à 1,5 case du trait : le trait le plus proche de cette distance, le plus longé.
    const cost = Math.abs(gap - 1.5 * cell) / cell - (1.5 * overlap) / l;
    if (!best || cost < best.cost) best = { s, cost };
  }
  if (best) {
    const { s } = best;
    const same = (s.b.x - s.a.x) * ux + (s.b.y - s.a.y) * uy > 0;
    return { a: same ? s.a : s.b, b: same ? s.b : s.a, kind: s.kind };
  }
  // Zone à gauche du contour : l'extérieur est à droite.
  const off = 1.5 * cell;
  return {
    a: { x: a.x + uy * off, y: a.y - ux * off },
    b: { x: b.x + uy * off, y: b.y - ux * off },
    kind: null,
  };
}

const project = (p: Pt, a: Pt, b: Pt): Pt => {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l2 ? ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2 : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
};

type Corner = { p: Pt; /** Nature du côté qui part de ce coin. */ kind: Side["kind"] };

/** Contour en cases ramené sur les vraies lignes du dessin. */
function exactContour(outline: readonly Pt[], index: BarrierIndex, cell: number): Corner[] {
  const ring = simplifyRing(outline, 1.6 * cell);
  if (ring.length < 3) return [];
  const sides = ring.map((p, i) => snapSide(p, ring[(i + 1) % ring.length] ?? p, index, cell));
  const corners: Corner[] = [];
  sides.forEach((side, i) => {
    const before = sides[(i + sides.length - 1) % sides.length];
    const vertex = ring[i];
    if (!before || !vertex) return;
    const x = crossing(before.a, before.b, side.a, side.b);
    if (x && distance(x, vertex) <= 8 * cell) {
      corners.push({ p: x, kind: side.kind });
      return;
    }
    // Deux côtés presque alignés : une marche entre les deux droites.
    corners.push({ p: project(vertex, before.a, before.b), kind: null });
    corners.push({ p: project(vertex, side.a, side.b), kind: side.kind });
  });
  return tidy(corners);
}

/** Coins confondus ou alignés retirés. */
function tidy(corners: readonly Corner[]): Corner[] {
  let list = corners.filter((c, i) => {
    const next = corners[(i + 1) % corners.length];
    return next && distance(c.p, next.p) > 3;
  });
  for (let changed = true; changed && list.length > 3;) {
    changed = false;
    list = list.filter((c, i) => {
      if (changed) return true;
      const a = list[(i + list.length - 1) % list.length];
      const b = list[(i + 1) % list.length];
      if (!a || !b) return true;
      // Petit accroc du quadrillage : un coin à moins de 2,5 cm de la ligne, collé à son voisin.
      const nick = Math.min(distance(a.p, c.p), distance(c.p, b.p)) < 60 ? 25 : 3;
      if (lineDistance(c.p, a.p, b.p) > nick) return true;
      changed = true;
      return false;
    });
  }
  return list;
}

const OPENING: readonly Side["kind"][] = ["door", "gap", "joinery"];

/**
 * Embrasures retirées : l'épaisseur du mur au droit d'une porte ou d'une fenêtre ne compte pas dans
 * la surface d'une pièce.
 */
function withoutRecesses(corners: readonly Corner[], every = false): Corner[] {
  let list = [...corners];
  for (let turn = 0; turn < 60; turn++) {
    const n = list.length;
    if (n < 6) break;
    const at = (i: number) => list[(i + n) % n];
    let done = false;
    for (let i = 0; i < n && !done; i++) {
      const [p0, p1, p2, p3, p4] = [at(i), at(i + 1), at(i + 2), at(i + 3), at(i + 4)];
      if (!p0 || !p1 || !p2 || !p3 || !p4) continue;
      if (!every && !OPENING.includes(p2.kind)) continue;
      const width = distance(p2.p, p3.p);
      const depth = distance(p1.p, p2.p);
      const back = distance(p3.p, p4.p);
      if (width < 200 || width > 5000) continue;
      // Un tableau de quelques centimètres est trop court pour que son angle soit sûr.
      if (angleBetween(p1.p, p2.p, p3.p, p4.p) > (Math.min(depth, back) < 200 ? 0.6 : 0.2))
        continue;
      const turnOut = cross(p0.p, p1.p, p2.p);
      const turnIn = cross(p2.p, p3.p, p4.p);
      // Contour parcouru zone à gauche : une avancée tourne à droite, puis deux fois à gauche.
      if (depth <= 650 && turnOut < 0 && turnIn > 0 && cross(p1.p, p2.p, p3.p) > 0) {
        const p5 = at(i + 5);
        if (back <= 650 && p5 && Math.abs(depth - back) <= 60 && cross(p3.p, p4.p, p5.p) < 0) {
          // Embrasure entre deux murs alignés.
          list = list.filter((c) => c !== p2 && c !== p3);
          done = true;
        } else if (back > depth) {
          // Ouverture dans un angle : le contour est coupé au nu du mur.
          const x = crossing(p0.p, p1.p, p3.p, p4.p);
          if (x) {
            const cut: Corner = { p: x, kind: p3.kind };
            list = list.flatMap((c) => (c === p2 ? [] : c === p3 ? [cut] : [c]));
            done = true;
          }
        }
      } else if (back <= 650 && depth > back && turnIn > 0 && cross(p1.p, p2.p, p3.p) > 0) {
        const p5 = at(i + 5);
        if (!p5 || cross(p3.p, p4.p, p5.p) >= 0) continue;
        const x = crossing(p4.p, p5.p, p1.p, p2.p);
        if (x) {
          const cut: Corner = { p: x, kind: p4.kind };
          list = list.flatMap((c) => (c === p2 ? [cut] : c === p3 || c === p4 ? [] : [c]));
          done = true;
        }
      }
    }
    if (!done) break;
    list = tidy(list);
  }
  return list;
}

const cross = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Surfaces plausibles d'une pièce selon son nom, en m². */
function plausible(name: string, m2: number): boolean {
  const n = fold(name);
  if (/^(wc|w\.? ?c|toilette)/.test(n)) return m2 >= 0.6 && m2 <= 15;
  if (/^(placard|pl\b|gaine|rangement)/.test(n)) return m2 >= 0.2 && m2 <= 30;
  if (/^(chambre|ch\b|sejour|salon|suite)/.test(n)) return m2 >= 4.5 && m2 <= 400;
  return m2 >= 0.6 && m2 <= 3000;
}

/** Nom secondaire dans une même pièce : placard, coin repas… */
const MINOR = /^(placard|pl\b|plac|gaine|rangement|rgt|coin|dressing|dress|escalier|cage)/;

/** Nom retenu quand plusieurs sont écrits dans la même pièce ; null si rien ne les départage. */
function mainLabel(labels: readonly RoomLabel[], m2: number): RoomLabel | null {
  const match = labels.filter((l) => l.writtenM2 !== null && gapOf(m2, l.writtenM2) < CONFIRMED);
  if (match.length === 1) return match[0] ?? null;
  const names = new Set(labels.map((l) => fold(l.name)));
  if (names.size === 1) return labels.find((l) => l.writtenM2 !== null) ?? labels[0] ?? null;
  const major = labels.filter((l) => !MINOR.test(fold(l.name)));
  return major.length === 1 ? (major[0] ?? null) : null;
}

const gapOf = (measured: number, written: number) => Math.abs(measured - written) / written;

/** Pièces dessinées en polygone fermé sur un calque de surfaces : leur contour est déjà exact. */
function drawnRooms(shapes: readonly CadLine[], unit: number, labels: readonly RoomLabel[]) {
  const found = new Map<RoomLabel, Pt[]>();
  const polygons = shapes
    .map((s) => s.points.map((p) => ({ x: p.x * unit, y: p.y * unit })))
    .map((points) => ({ points, m2: Math.abs(signedArea(points)) / 1e6 }))
    .filter((p) => p.m2 >= 0.4 && p.m2 <= 3000)
    .sort((a, b) => a.m2 - b.m2);
  for (const label of labels) {
    const polygon = polygons.find((p) => inside(label.at, p.points));
    if (!polygon || !plausible(label.name, polygon.m2)) continue;
    if (label.writtenM2 !== null && gapOf(polygon.m2, label.writtenM2) > REJECTED) continue;
    found.set(label, polygon.points);
  }
  return found;
}

const ROOM_LAYER = /surf|piece|room|\barea|shab|habitable/;

/** Pièces d'une zone du dessin ; `labels` et `box` en millimètres. */
export function findRooms(
  drawing: Pick<CadDrawing, "shapes" | "arcs">,
  unit: number,
  box: Box,
  labels: readonly RoomLabel[],
): RoomSearch {
  const none: RoomSearch = { rooms: [], pairs: [], score: 0 };
  if (labels.length === 0) return none;
  const outlines = drawing.shapes.filter(
    (s): s is CadLine => s.kind === "line" && s.closed && !s.soft && ROOM_LAYER.test(fold(s.layer)),
  );
  const drawn = drawnRooms(outlines, unit, labels);
  let best = none;
  for (const choice of LAYER_CHOICES) {
    const barriers = barriersOf(drawing, unit, box, choice);
    if (barriers.length < 4) continue;
    const search = searchRooms(barriers, box, labels, choice);
    if (search.score > best.score) best = search;
    // Toutes les pièces trouvées et confirmées : inutile d'essayer d'autres calques.
    if (best.score >= 3 * labels.length * 0.95) break;
  }
  if (drawn.size === 0) return best;
  const rooms = best.rooms.filter((r) => ![...drawn.keys()].some((l) => inside(l.at, r.contour)));
  for (const [label, contour] of drawn) rooms.push(roomOf(label, contour));
  return { ...best, rooms, score: best.score + drawn.size };
}

const roomOf = (label: RoomLabel, contour: Pt[]): CadRoom => ({
  name: label.name,
  contour,
  areaMm2: Math.abs(signedArea(contour)),
  perimeterMm: perimeter(contour),
  writtenM2: label.writtenM2,
});

function searchRooms(
  barriers: readonly Barrier[],
  around: Box,
  labels: readonly RoomLabel[],
  choice: (typeof LAYER_CHOICES)[number],
): RoomSearch {
  const margin = 300;
  const box = {
    minX: around.minX - margin,
    minY: around.minY - margin,
    maxX: around.maxX + margin,
    maxY: around.maxY + margin,
  };
  const cell = Math.max(MIN_CELL, Math.sqrt((boxWidth(box) * boxHeight(box)) / MAX_CELLS));
  if (!(cell <= MAX_CELL)) return { rooms: [], pairs: [], score: 0 };
  const grid = new Grid(box, cell);
  const gaps = barriers.filter((b) => b.kind === "gap").slice(0, 60_000);
  for (const b of barriers) if (b.kind !== "gap") grid.draw(b.a, b.b, 1);
  grid.thicken();
  gaps.forEach((b, i) => grid.draw(b.a, b.b, i + 2));

  const zones: Zone[] = [];
  for (const label of labels) {
    const from = grid.free(label.at);
    if (from < 0) continue;
    const known = zones[(grid.zones[from] ?? 0) - 1];
    if (known) known.labels.push(label);
    else zones.push({ ...grid.fill(from, zones.length + 1), labels: [label] });
  }
  joinPockets(grid, gaps, zones, cell);

  const index = new BarrierIndex(barriers);
  const found: { room: CadRoom; confirmed: boolean }[] = [];
  const pairs: RoomSearch["pairs"] = [];
  let score = 0;
  for (const zone of zones) {
    if (zone.open || zone.labels.length === 0) continue;
    const rough = exactContour(grid.outline(zone), index, cell);
    if (rough.length < 3) continue;
    // Du plus probable au moins probable ; le dernier suppose que toute niche est une embrasure.
    const choices = [withoutRecesses(rough), rough, withoutRecesses(rough, true)]
      .map((c) => c.map((k) => k.p))
      .filter((c) => c.length >= 3);
    const m2 = (c: readonly Pt[]) => Math.abs(signedArea(c)) / 1e6;
    let contour = choices[0];
    if (!contour) continue;
    const label = mainLabel(zone.labels, m2(contour));
    if (!label) continue;
    const written = label.writtenM2;
    if (written !== null) {
      // Certains architectes comptent les embrasures : un autre contour n'est pris que s'il donne
      // leur surface. Une surface écrite fausse ne doit pas tirer la mesure vers elle.
      const closest = choices.reduce((a, b) =>
        gapOf(m2(b), written) < gapOf(m2(a), written) - 0.002 ? b : a,
      );
      if (gapOf(m2(closest), written) < CONFIRMED) contour = closest;
      pairs.push({ measuredM2: m2(contour), writtenM2: written });
    }
    const gap = written === null ? null : gapOf(m2(contour), written);
    if (gap !== null && gap > REJECTED) {
      score -= 1;
      continue;
    }
    if (gap === null && !plausible(label.name, m2(contour))) continue;
    const confirmed = gap !== null && gap < CONFIRMED;
    score += confirmed ? 3 : gap !== null && gap < 0.08 ? 1.5 : 1;
    found.push({ room: roomOf(label, contour), confirmed });
  }
  // Pièces sans surface écrite : gardées si les calques de murs sont reconnus, ou si les pièces qui
  // en ont une la confirment.
  const compared = pairs.length;
  const confirmed = found.filter((f) => f.confirmed).length;
  const sure =
    compared >= 2
      ? confirmed >= compared / 2
      : choice === "walls" || found.length >= labels.length * (choice === "all" ? 0.8 : 0.6);
  return { rooms: found.filter((f) => f.confirmed || sure).map((f) => f.room), pairs, score };
}

/**
 * Renfoncement séparé de sa pièce par un vide refermé : rattaché quand il n'a pas de nom et ne
 * donne que sur cette pièce (entrée d'une chambre, séjour en L).
 */
function joinPockets(grid: Grid, gaps: readonly Barrier[], zones: Zone[], cell: number): void {
  for (let turn = 0; turn < 3; turn++) {
    let joined = false;
    for (const zone of [...zones]) {
      if (zone.open || zone.labels.length === 0) continue;
      for (const id of [...zone.gaps]) {
        const gap = gaps[id];
        if (!gap) continue;
        const l = distance(gap.a, gap.b);
        const n = { x: -(gap.b.y - gap.a.y) / l, y: (gap.b.x - gap.a.x) / l };
        const mid = { x: (gap.a.x + gap.b.x) / 2, y: (gap.a.y + gap.b.y) / 2 };
        const sides = [1, -1].map((s) =>
          grid.index({ x: mid.x + n.x * s * 2.5 * cell, y: mid.y + n.y * s * 2.5 * cell }),
        );
        const outside = sides.filter(
          (k) => k >= 0 && grid.walls[k] === 0 && grid.zones[k] !== zone.id,
        );
        const other = outside[0];
        if (outside.length !== 1 || other === undefined) continue;
        let pocket = zones[(grid.zones[other] ?? 0) - 1];
        if (!pocket) {
          pocket = { ...grid.fill(other, zones.length + 1), labels: [] };
          zones.push(pocket);
        }
        if (pocket.open || pocket.labels.length > 0 || pocket.cells === 0) continue;
        const depth = (pocket.cells * cell * cell) / l;
        const neighbours = zones.filter(
          (z) => z !== pocket && z.cells > 0 && [...z.gaps].some((g) => pocket.gaps.has(g)),
        );
        if (depth < 350 || neighbours.length !== 1) continue;
        // Le vide disparaît, les deux zones n'en font plus qu'une.
        merge(grid, zone, pocket);
        joined = true;
      }
    }
    if (!joined) break;
  }
}

function merge(grid: Grid, zone: Zone, pocket: Zone): void {
  const shared = new Set([...zone.gaps].filter((g) => pocket.gaps.has(g)).map((g) => g + 2));
  let { cells, first } = zone;
  for (let k = 0; k < grid.zones.length; k++) {
    if (grid.zones[k] === pocket.id || shared.has(grid.walls[k] ?? 0)) {
      if (grid.walls[k] !== 0) grid.walls[k] = 0;
      if (grid.zones[k] !== zone.id) cells++;
      grid.zones[k] = zone.id;
      if (k < first) first = k;
    }
  }
  zone.cells = cells;
  zone.first = first;
  for (const g of pocket.gaps) zone.gaps.add(g);
  for (const g of shared) zone.gaps.delete(g - 2);
  pocket.cells = 0;
  pocket.gaps.clear();
}
