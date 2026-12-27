// Le bâtiment (F-434, ADR 0601) : un seul contour, et les postes du gros œuvre, des façades, des
// doublages et de la toiture se calculent. Le contour est proposé à partir des pièces déjà tracées
// (aucun appel au modèle), puis corrigé par l'artisan ; les hauteurs, la pente et l'épaisseur des
// murs sont les siennes. Une valeur absente laisse le poste vide et dit ce qu'il lui manque.

import { scaleFromMarks, type SavedMark } from "./plan-marks";
import {
  contourText,
  markPoints,
  parseContour,
  polygonAreaPx,
  polygonPerimeterPx,
  type PlanPoint,
  type PlanTrace,
} from "./plan-measure";
import { TAKEOFF_RULES } from "./plan-takeoff";
import { formatPlanMeasure, slopeFactorMilli, type PlanWorkKind } from "./plan-works";

// ---------------------------------------------------------------------------------------------
// Contour proposé
// ---------------------------------------------------------------------------------------------

export type RoomsOutline = {
  /** Contour intérieur des murs extérieurs, puis leur contour extérieur, en pixels de l'image. */
  inner: PlanPoint[];
  outer: PlanPoint[];
  /** Longueur des murs intérieurs et cloisons ; null si trop de pièces manquent pour le savoir. */
  partitionsMm: number | null;
};

/** Mur le plus épais entre deux pièces voisines : au-delà, ce sont deux corps de bâtiment. */
const WIDEST_WALL_MM = 500;
/** Part des pièces dans le contour : en dessous, il en manque trop pour compter les cloisons. */
const ROOMS_SHARE = 0.85;
export const DEFAULT_WALL_MM = 300;

type Grid = { cols: number; rows: number; cells: Uint8Array };

/** Agrandit (`on` = 1) ou rogne (`on` = 0) d'un carré de côté 2r + 1 : les angles restent droits. */
function spread({ cols, rows, cells }: Grid, r: number, on: 0 | 1): Uint8Array {
  const pass = (from: Uint8Array, length: number, lines: number, step: number, jump: number) => {
    const to = new Uint8Array(from.length).fill(on ? 0 : 1);
    for (let line = 0; line < lines; line += 1) {
      let near = -Infinity;
      const at = (i: number) => line * jump + i * step;
      for (let i = 0; i < length + r; i += 1) {
        if (i < length && from[at(i)] === on) near = i;
        const target = i - r;
        // Dernière case allumée au plus r plus loin, donc à moins de r de part et d'autre.
        if (target >= 0 && near >= target - r) to[at(target)] = on;
      }
    }
    return to;
  };
  return pass(pass(cells, cols, rows, 1, cols), rows, cols, cols, 1);
}

/** Cases d'un polygone (règle pair-impair, au centre de chaque case). */
function fill(grid: Grid, points: readonly PlanPoint[]) {
  for (let row = 0; row < grid.rows; row += 1) {
    const y = row + 0.5;
    const cuts: number[] = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      if (q && p.y > y !== q.y > y) cuts.push(p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x));
    });
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const from = Math.max(0, Math.ceil((cuts[i] ?? 0) - 0.5));
      const to = Math.min(grid.cols - 1, Math.ceil((cuts[i + 1] ?? 0) - 0.5) - 1);
      for (let col = from; col <= to; col += 1) grid.cells[row * grid.cols + col] = 1;
    }
  }
}

/** Cases reliées à celles de départ, parmi celles qui valent `value`. */
function flood({ cols, rows, cells }: Grid, start: number, value: 0 | 1, seen: Uint8Array) {
  const stack = [start];
  const found: number[] = [];
  seen[start] = 1;
  while (stack.length) {
    const cell = stack.pop() ?? 0;
    found.push(cell);
    const col = cell % cols;
    const next = [
      col > 0 ? cell - 1 : -1,
      col < cols - 1 ? cell + 1 : -1,
      cell - cols,
      cell + cols,
    ];
    for (const n of next) {
      if (n < 0 || n >= cols * rows || seen[n] || cells[n] !== value) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return found;
}

/** Bord extérieur d'une forme pleine d'un seul tenant, dans le sens des aiguilles d'une montre. */
function border({ cols, rows, cells }: Grid): PlanPoint[] {
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < cols && y < rows && cells[y * cols + x] === 1;
  const start = cells.indexOf(1);
  if (start < 0) return [];
  // À droite, en bas, à gauche, en haut.
  const moves = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const;
  // Cases devant à gauche et devant à droite de chaque sens de marche.
  const ahead = [
    [0, -1, 0, 0],
    [0, 0, -1, 0],
    [-1, 0, -1, -1],
    [-1, -1, 0, -1],
  ] as const;
  const first = { x: start % cols, y: Math.floor(start / cols) };
  const points: PlanPoint[] = [];
  let { x, y } = first;
  let way = 0;
  for (let i = 0; i < 4 * cells.length; i += 1) {
    const [dx, dy] = moves[way] ?? moves[0];
    x += dx;
    y += dy;
    const [lx, ly, rx, ry] = ahead[way] ?? ahead[0];
    const left = on(x + lx, y + ly);
    const right = on(x + rx, y + ry);
    const turned = !right ? (way + 1) % 4 : left ? (way + 3) % 4 : way;
    if (turned !== way) points.push({ x, y });
    way = turned;
    if (x === first.x && y === first.y) break;
  }
  return points;
}

/** Points utiles d'un contour fermé : ceux qui s'en écartent de moins de `reach` disparaissent. */
function simplify(points: readonly PlanPoint[], reach: number): PlanPoint[] {
  const cut = (list: readonly PlanPoint[]): PlanPoint[] => {
    const a = list[0];
    const b = list[list.length - 1];
    if (!a || !b || list.length < 3) return [...list];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    let far = 0;
    let at = 0;
    list.forEach((p, i) => {
      const away = length
        ? Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length
        : Math.hypot(p.x - a.x, p.y - a.y);
      if (away > far) {
        far = away;
        at = i;
      }
    });
    return far <= reach
      ? [a, b]
      : [...cut(list.slice(0, at + 1)).slice(0, -1), ...cut(list.slice(at))];
  };
  const [first] = points;
  if (!first) return [];
  // Départ d'un point sûr de rester : le plus éloigné du premier, puis le plus éloigné de lui.
  const farthest = (from: PlanPoint) =>
    points.reduce(
      (best, p, i) => {
        const away = Math.hypot(p.x - from.x, p.y - from.y);
        return away > best.away ? { away, i } : best;
      },
      { away: -1, i: 0 },
    ).i;
  const i = farthest(first);
  const turned = [...points.slice(i), ...points.slice(0, i)];
  const start = turned[0] ?? first;
  const j = turned.reduce(
    (best, p, k) => {
      const away = Math.hypot(p.x - start.x, p.y - start.y);
      return away > best.away ? { away, k } : best;
    },
    { away: -1, k: 0 },
  ).k;
  return [
    ...cut(turned.slice(0, j + 1)).slice(0, -1),
    ...cut([...turned.slice(j), start]).slice(0, -1),
  ];
}

/** Côtés presque droits remis d'équerre avec l'image. */
function straighten(points: readonly PlanPoint[]): PlanPoint[] {
  const out = points.map((p) => ({ ...p }));
  out.forEach((p, i) => {
    const q = out[(i + 1) % out.length];
    if (!q) return;
    const dx = Math.abs(q.x - p.x);
    const dy = Math.abs(q.y - p.y);
    if (dy < dx * 0.05) p.y = q.y = (p.y + q.y) / 2;
    else if (dx < dy * 0.05) p.x = q.x = (p.x + q.x) / 2;
  });
  return out;
}

/**
 * Côtés droits ramenés sur ceux des pièces : la grille arrondit à la case, le plan donne la cote.
 * Plusieurs pièces longent un même mur, la plus longue pèse le plus.
 */
function settle(
  points: readonly PlanPoint[],
  rooms: readonly (readonly PlanPoint[])[],
  reach: number,
): PlanPoint[] {
  const out = points.map((p) => ({ ...p }));
  for (const [axis, along] of [
    ["x", "y"],
    ["y", "x"],
  ] as const) {
    const sides = rooms.flatMap((room) =>
      room.flatMap((p, i) => {
        const q = room[(i + 1) % room.length];
        const length = q ? Math.abs(q[along] - p[along]) : 0;
        if (!q || Math.abs(q[axis] - p[axis]) >= length * 0.05) return [];
        const from = Math.min(p[along], q[along]);
        return [{ at: (p[axis] + q[axis]) / 2, from, to: from + length }];
      }),
    );
    out.forEach((p, i) => {
      const q = out[(i + 1) % out.length];
      if (!q || p[axis] !== q[axis]) return;
      const [from, to] = [Math.min(p[along], q[along]), Math.max(p[along], q[along])];
      let sum = 0;
      let weight = 0;
      for (const side of sides) {
        const shared = Math.min(to, side.to) - Math.max(from, side.from);
        if (shared <= 0 || Math.abs(side.at - p[axis]) > reach) continue;
        sum += side.at * shared;
        weight += shared;
      }
      if (weight) p[axis] = q[axis] = Math.round((sum / weight) * 10) / 10;
    });
  }
  return out;
}

const signedArea = (points: readonly PlanPoint[]) =>
  points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    return sum + p.x * q.y - q.x * p.y;
  }, 0) / 2;

/** Contour agrandi de `by` pixels de chaque côté, angles compris. */
export function growOutline(points: readonly PlanPoint[], by: number): PlanPoint[] {
  const side = signedArea(points) > 0 ? 1 : -1;
  const n = points.length;
  return points.map((p, i) => {
    const a = points[(i + n - 1) % n] ?? p;
    const b = points[(i + 1) % n] ?? p;
    const normal = (u: PlanPoint, v: PlanPoint) => {
      const length = Math.hypot(v.x - u.x, v.y - u.y) || 1;
      return { x: (side * (v.y - u.y)) / length, y: (-side * (v.x - u.x)) / length };
    };
    const m = normal(a, p);
    const k = normal(p, b);
    const reach = by / Math.max(0.3, 1 + m.x * k.x + m.y * k.y);
    return { x: p.x + (m.x + k.x) * reach, y: p.y + (m.y + k.y) * reach };
  });
}

/**
 * Contour du bâtiment tiré des pièces tracées sur une page : les pièces réunies par-dessus leurs
 * cloisons, puis agrandies de l'épaisseur des murs extérieurs. Les cloisons se déduisent des
 * périmètres : chacune borde deux pièces, un mur extérieur n'en borde qu'une. Null si les pièces
 * sont éparses ou sans échelle : mieux vaut ne rien proposer.
 */
export function outlineOfRooms(
  rooms: readonly (readonly PlanPoint[])[],
  mmPerPx: number,
  wallMm: number = DEFAULT_WALL_MM,
): RoomsOutline | null {
  const contours = rooms.filter((r) => r.length >= 3);
  if (!contours.length || !(mmPerPx > 0) || !Number.isFinite(mmPerPx)) return null;
  const xs = contours.flatMap((r) => r.map((p) => p.x));
  const ys = contours.flatMap((r) => r.map((p) => p.y));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const span = Math.max(Math.max(...xs) - left, Math.max(...ys) - top);
  // Une case de 4 cm au moins, 500 cases au plus sur le grand côté.
  const cell = Math.max(40 / mmPerPx, span / 500);
  const reach = Math.max(1, Math.ceil(WIDEST_WALL_MM / 2 / mmPerPx / cell));
  const margin = reach + 2;
  const grid: Grid = {
    cols: Math.ceil((Math.max(...xs) - left) / cell) + 2 * margin,
    rows: Math.ceil((Math.max(...ys) - top) / cell) + 2 * margin,
    cells: new Uint8Array(0),
  };
  grid.cells = new Uint8Array(grid.cols * grid.rows);
  for (const room of contours) {
    fill(
      grid,
      room.map((p) => ({ x: (p.x - left) / cell + margin, y: (p.y - top) / cell + margin })),
    );
  }
  const raw = grid.cells.reduce((sum, c) => sum + c, 0);
  grid.cells = spread(grid, reach, 1);
  grid.cells = spread(grid, reach, 0);

  // Le corps de bâtiment principal, ses vides intérieurs comblés (gaine, pièce non tracée).
  const seen = new Uint8Array(grid.cells.length);
  let main: number[] = [];
  grid.cells.forEach((c, i) => {
    if (c === 1 && !seen[i]) {
      const found = flood(grid, i, 1, seen);
      if (found.length > main.length) main = found;
    }
  });
  const total = grid.cells.reduce((sum, c) => sum + c, 0);
  if (!raw || main.length < total * 0.9) return null;
  grid.cells = new Uint8Array(grid.cells.length);
  for (const i of main) grid.cells[i] = 1;
  const outside = new Uint8Array(grid.cells.length);
  flood(grid, 0, 0, outside);
  grid.cells = outside.map((out) => (out ? 0 : 1));

  const edge = border(grid).map((p) => ({
    x: (p.x - margin) * cell + left,
    y: (p.y - margin) * cell + top,
  }));
  let tolerance = Math.max(1.5 * cell, 100 / mmPerPx);
  let inner = straighten(simplify(edge, tolerance));
  while (inner.length > 40) {
    tolerance *= 1.5;
    inner = straighten(simplify(edge, tolerance));
  }
  if (inner.length < 3) return null;
  inner = settle(inner, contours, Math.max(1.5 * cell, 100 / mmPerPx));

  const share =
    contours.reduce((sum, r) => sum + polygonAreaPx(r), 0) / Math.max(1, polygonAreaPx(inner));
  const between =
    ((contours.reduce((sum, r) => sum + polygonPerimeterPx(r), 0) - polygonPerimeterPx(inner)) /
      2) *
    mmPerPx;
  return {
    inner,
    outer: growOutline(inner, wallMm / mmPerPx),
    partitionsMm:
      share >= ROOMS_SHARE && contours.length > 1 && between > 0
        ? Math.round(between / 10) * 10
        : null,
  };
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Pièce dehors (terrasse, balcon, piscine…) : elle n'est pas dans le contour du bâtiment. */
export const isOutdoorRoom = (name: string): boolean =>
  /\b(terrasses?|balcons?|loggias?|patios?|jardins?|piscines?|cours?|courettes?|porches?|carports?|preaux?|auvents?|parkings?|stationnements?|exterieure?s?)\b/.test(
    plain(name),
  );

/** Une page de plan et les contours de ses pièces, de quoi proposer celui du bâtiment. */
export type BuildingPage = {
  file: number;
  page: number;
  mmPerPx: number;
  contours: PlanPoint[][];
};

/**
 * Pages dont les pièces sont au relevé, celle qui en montre le plus d'abord. Une pièce retracée par
 * l'artisan remplace le contour de MENAO ; terrasses et balcons restent dehors.
 */
export function buildingPages({
  traces,
  marks,
  rooms,
}: {
  traces: readonly PlanTrace[];
  marks: readonly SavedMark[];
  rooms: readonly { file: number | null; page: number | null }[];
}): BuildingPage[] {
  const pages = new Map<string, BuildingPage>();
  const at = (file: number, page: number, mmPerPx: number | null) => {
    const key = `${file}:${page}`;
    const found = pages.get(key) ?? (mmPerPx ? { file, page, mmPerPx, contours: [] } : null);
    if (found) pages.set(key, found);
    return found;
  };
  const byHand = marks.filter((m) => m.kind === "surface" && !isOutdoorRoom(m.name));
  for (const trace of traces) {
    const page = trace.page ?? 1;
    const target = at(trace.file, page, trace.umPerPx / 1000);
    const redone = new Set(
      byHand.flatMap((m) => (m.file === trace.file && m.page === page ? [plain(m.name)] : [])),
    );
    for (const room of trace.rooms) {
      if (isOutdoorRoom(room.name) || redone.has(plain(room.name))) continue;
      const contour = parseContour(room.contour, trace.width, trace.height);
      if (contour) target?.contours.push(contour);
    }
  }
  for (const m of byHand) {
    at(m.file, m.page, scaleFromMarks(marks, m.file, m.page))?.contours.push(m.points);
  }
  const drawn = [...pages.values()].filter((p) => p.contours.length > 0);
  const listed = drawn.filter((p) =>
    rooms.some((r) => r.file === p.file && (r.page ?? 1) === p.page),
  );
  return (listed.length ? listed : drawn).sort((a, b) => b.contours.length - a.contours.length);
}

/** Cloisons de toutes les pages ; null dès qu'une page ne permet pas de les mesurer. */
export function partitionsOf(pages: readonly BuildingPage[]): number | null {
  const lengths = pages.map((p) => outlineOfRooms(p.contours, p.mmPerPx)?.partitionsMm ?? null);
  return lengths.length && lengths.every((x) => x !== null)
    ? lengths.reduce((sum: number, x) => sum + (x ?? 0), 0)
    : null;
}

/** Point ajouté à un contour fermé, sur son côté le plus proche ; à la suite avant trois points. */
export function insertOnEdge(points: readonly PlanPoint[], p: PlanPoint): PlanPoint[] {
  if (points.length < 3) return [...points, p];
  let least = Infinity;
  let at = points.length;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length] ?? a;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
    const k = Math.max(0, Math.min(1, along));
    const away = Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
    if (away < least) {
      least = away;
      at = i + 1;
    }
  });
  return [...points.slice(0, at), p, ...points.slice(at)];
}

/** Longueur et largeur (mm) d'un contour rectangulaire, la plus grande d'abord ; sinon null. */
export function rectangleSides(
  points: readonly PlanPoint[],
  mmPerPx: number,
): [number, number] | null {
  const [a, b, c, d] = points;
  if (points.length !== 4 || !a || !b || !c || !d) return null;
  const sides = [a, b, c, d].map((p, i, all) => {
    const q = all[(i + 1) % 4] ?? p;
    return { x: q.x - p.x, y: q.y - p.y, length: Math.hypot(q.x - p.x, q.y - p.y) };
  });
  const square = sides.every((u, i) => {
    const v = sides[(i + 1) % 4] ?? u;
    // Angle droit à 4° près.
    return (
      u.length > 0 && v.length > 0 && Math.abs(u.x * v.x + u.y * v.y) < 0.07 * u.length * v.length
    );
  });
  if (!square) return null;
  const mean = (i: number) =>
    Math.round(((((sides[i]?.length ?? 0) + (sides[i + 2]?.length ?? 0)) / 2) * mmPerPx) / 10) * 10;
  const [m, n] = [mean(0), mean(1)];
  return m >= n ? [m, n] : [n, m];
}

// ---------------------------------------------------------------------------------------------
// Postes calculés
// ---------------------------------------------------------------------------------------------

export type Building = {
  /** Surface et périmètre hors tout (contour extérieur des murs), d'un niveau. */
  areaCm2: number;
  perimeterMm: number;
  /** Côtés d'un bâtiment rectangulaire, le plus long d'abord. */
  sidesMm: [number, number] | null;
  wallMm: number;
  levels: number;
  /** Hauteur des façades, du sol à l'égout du toit. */
  facadeMm: number | null;
  /** Hauteur sous plafond. */
  roomMm: number | null;
  /** Portes, fenêtres et baies des murs extérieurs, tous niveaux. */
  openingsCm2: number | null;
  /** Cloisons, tous niveaux. */
  partitionsMm: number | null;
  roof: "pente" | "terrasse" | null;
  slopeValue: number | null;
  slopeUnit: "pourcent" | "degres";
  pans: 2 | 4 | null;
  overhangMm: number | null;
  /** Gouttières d'un toit à deux pans sur un bâtiment qui n'est pas rectangulaire. */
  guttersMm: number | null;
  /** Fouilles des fondations. */
  trenchWidthMm: number | null;
  trenchDepthMm: number | null;
};

export const EMPTY_BUILDING: Building = {
  areaCm2: 0,
  perimeterMm: 0,
  sidesMm: null,
  wallMm: DEFAULT_WALL_MM,
  levels: 1,
  facadeMm: null,
  roomMm: null,
  openingsCm2: null,
  partitionsMm: null,
  roof: null,
  slopeValue: null,
  slopeUnit: "pourcent",
  pans: null,
  overhangMm: null,
  guttersMm: null,
  trenchWidthMm: null,
  trenchDepthMm: null,
};

/** Métiers dont les postes se calculent avec le bâtiment. */
export const BUILDING_TRADES = [
  "terrassier",
  "macon",
  "plaquiste",
  "facadier",
  "couvreur",
  "etancheur",
] as const;

export const BUILDING_KEYS = [
  "decapage",
  "fouilles",
  "fondations",
  "dallage",
  "murs",
  "plancher",
  "doublage",
  "cloisons",
  "ravalement",
  "echafaudage",
  "charpente",
  "couverture",
  "gouttieres",
  "terrasse",
  "releves",
] as const;
export type BuildingKey = (typeof BUILDING_KEYS)[number];

/** Ce qu'il manque à un poste pour se calculer. */
export type BuildingNeed =
  | "hauteur"
  | "hauteur_pieces"
  | "ouvertures"
  | "cloisons"
  | "toiture"
  | "pente"
  | "pans"
  | "gouttieres"
  | "fondations";

export type BuildingPost = {
  key: BuildingKey;
  trade: (typeof BUILDING_TRADES)[number];
  name: string;
  kind: PlanWorkKind;
  quantityMilli: number | null;
  /** Calcul affiché, sans son résultat. */
  detail: string | null;
  needs: BuildingNeed | null;
};

const NAMES: Record<BuildingKey, [BuildingPost["trade"], PlanWorkKind, string]> = {
  decapage: ["terrassier", "surface", "Décapage de la terre végétale"],
  fouilles: ["terrassier", "volume", "Fouilles en rigole pour fondations"],
  fondations: ["macon", "lineaire", "Fondations filantes, fouille comprise"],
  dallage: ["macon", "surface", "Dallage sur terre-plein"],
  murs: ["macon", "surface", "Murs extérieurs en blocs béton de 20 cm"],
  plancher: ["macon", "surface", "Plancher à poutrelles et entrevous"],
  doublage: ["plaquiste", "surface", "Doublage isolant des murs extérieurs"],
  cloisons: ["plaquiste", "surface", "Cloisons de distribution"],
  ravalement: ["facadier", "surface", "Peinture des façades"],
  echafaudage: ["facadier", "surface", "Échafaudage de façade"],
  charpente: ["couvreur", "surface", "Charpente"],
  couverture: ["couvreur", "surface", "Couverture en tuiles"],
  gouttieres: ["couvreur", "lineaire", "Gouttières en zinc"],
  terrasse: ["etancheur", "surface", "Étanchéité bicouche de la toiture-terrasse"],
  releves: ["etancheur", "lineaire", "Relevés d'étanchéité"],
};

/**
 * Même poste, autre ouvrage selon les lots du dossier : rien n'est compté deux fois. Le terrassier
 * qui creuse retire la fouille du maçon ; des murs que l'on monte s'enduisent, ils ne se repeignent
 * pas.
 */
const WITH_TRADE: Partial<Record<BuildingKey, [BuildingPost["trade"], string]>> = {
  fondations: ["terrassier", "Semelles filantes en béton armé, fouille non comprise"],
  ravalement: ["macon", "Enduit monocouche des façades"],
};

/** Mots d'un ouvrage déjà au relevé qui font double emploi avec un poste du bâtiment. */
const SAME_WORK: Record<BuildingKey, RegExp> = {
  decapage: /decapage|terre vegetale/,
  fouilles: /fouille|rigole|tranchee/,
  fondations: /fondation|semelle/,
  dallage: /dallage|dalle/,
  murs: /\bmurs?\b|maconnerie|parpaing|agglo|bloc|brique/,
  plancher: /plancher|hourdis|poutrelle/,
  doublage: /doublage|isolation des murs/,
  cloisons: /cloison/,
  ravalement: /ravalement|facade|enduit/,
  echafaudage: /echafaudage/,
  charpente: /charpente|fermette/,
  couverture: /couverture|tuile|ardoise|versant/,
  gouttieres: /gouttiere|cheneau/,
  terrasse: /etancheite|toiture terrasse/,
  releves: /releve/,
};

/** Ouvrage du relevé qui dit déjà ce poste, dans le même lot. */
export function sameBuildingWork<T extends { name: string; trade: string | null }>(
  post: Pick<BuildingPost, "key" | "trade">,
  works: readonly T[],
): T | null {
  return (
    works.find((w) => w.trade === post.trade && SAME_WORK[post.key].test(plain(w.name))) ?? null
  );
}

const metres = (mm: number) => `${formatPlanMeasure(mm)} m`;
const squares = (milli: number) => `${formatPlanMeasure(milli)} m²`;
const hundredth = (milli: number) => Math.round(milli / 10) * 10;
const plainSlope = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, useGrouping: false });
const factorText = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

/**
 * Postes du bâtiment pour les lots choisis. `wall`, `d` : agrandir ou rogner un contour à angles
 * droits de `e` change sa surface de périmètre × e ± 4 e², et son périmètre de 8 e.
 */
export function buildingPosts(b: Building, trades: readonly string[]): BuildingPost[] {
  if (!(b.areaCm2 > 0) || !(b.perimeterMm > 0)) return [];
  const area = b.areaCm2 / 10; // millièmes de m²
  const opened = (b.openingsCm2 ?? 0) / 10;
  const less = opened > 0 ? ` − ${squares(opened)} d'ouvertures` : "";
  const grown = (mm: number) => area + (b.perimeterMm * mm) / 1000 + (4 * mm * mm) / 1000;
  const factor = b.roof === "pente" ? slopeFactorMilli(b.slopeValue, b.slopeUnit) : null;
  const inside = b.perimeterMm - 8 * b.wallMm;
  const posts: BuildingPost[] = [];
  const add = (
    key: BuildingKey,
    value: { milli: number; detail: string } | { needs: BuildingNeed },
  ) => {
    const [trade, kind, alone] = NAMES[key];
    if (!trades.includes(trade)) return;
    const [other, shared] = WITH_TRADE[key] ?? [];
    const name = shared && other && trades.includes(other) ? shared : alone;
    const milli = "milli" in value ? hundredth(value.milli) : 0;
    posts.push({
      key,
      trade,
      kind,
      name,
      quantityMilli: milli > 0 ? milli : null,
      detail: "milli" in value && milli > 0 ? value.detail : null,
      needs: "needs" in value ? value.needs : milli > 0 ? null : "ouvertures",
    });
  };

  add("decapage", { milli: area, detail: "Emprise du bâtiment" });
  add(
    "fouilles",
    b.trenchWidthMm && b.trenchDepthMm
      ? {
          milli: (((b.perimeterMm * b.trenchWidthMm) / 1000) * b.trenchDepthMm) / 1000,
          detail: `${metres(b.perimeterMm)} × ${metres(b.trenchWidthMm)} × ${metres(b.trenchDepthMm)}`,
        }
      : { needs: "fondations" },
  );
  add("fondations", { milli: b.perimeterMm, detail: "Périmètre du bâtiment" });
  add("dallage", { milli: area, detail: "Emprise du bâtiment" });

  // Pignons d'un toit à deux pans, sur les petits côtés : deux triangles.
  const [, short] = b.sidesMm ?? [0, 0];
  const rise =
    factor !== null && b.pans === 2 && short > 0
      ? (short / 2) * Math.sqrt((factor / 1000) ** 2 - 1)
      : 0;
  const gables = hundredth((short * rise) / 1000);
  const gablesText =
    gables > 0
      ? ` + ${squares(gables)} de pignons`
      : b.roof === "pente" && b.pans !== 4
        ? ", hors pignons"
        : "";
  const facade = b.facadeMm ? (b.perimeterMm * b.facadeMm) / 1000 : 0;
  const walls = b.facadeMm
    ? {
        milli: facade - opened + gables,
        detail: `${metres(b.perimeterMm)} × ${metres(b.facadeMm)}${less}${gablesText}`,
      }
    : ({ needs: "hauteur" } as const);
  add("murs", walls);
  if (b.levels > 1) {
    add("plancher", {
      milli: area * (b.levels - 1),
      detail:
        b.levels > 2
          ? `${squares(area)} × ${b.levels - 1} planchers`
          : "Emprise du bâtiment, trémie non déduite",
    });
  }
  const floors = b.levels > 1 ? ` × ${b.levels} niveaux` : "";
  add(
    "doublage",
    b.roomMm
      ? {
          milli: ((inside * b.roomMm) / 1000) * b.levels - opened,
          detail: `${metres(inside)} × ${metres(b.roomMm)}${floors}${less}`,
        }
      : { needs: "hauteur_pieces" },
  );
  add(
    "cloisons",
    !b.partitionsMm
      ? { needs: "cloisons" }
      : b.roomMm
        ? {
            milli: (b.partitionsMm * b.roomMm) / 1000,
            detail: `${metres(b.partitionsMm)} × ${metres(b.roomMm)}, portes non déduites`,
          }
        : { needs: "hauteur_pieces" },
  );
  add("ravalement", walls);
  add(
    "echafaudage",
    b.facadeMm
      ? { milli: facade, detail: `${metres(b.perimeterMm)} × ${metres(b.facadeMm)}` }
      : { needs: "hauteur" },
  );

  if (b.roof !== "terrasse") {
    const over = b.overhangMm ?? 0;
    const ground = hundredth(grown(over));
    const slope = `${plainSlope.format(b.slopeValue ?? 0)}${b.slopeUnit === "degres" ? "°" : " %"}`;
    const need: BuildingNeed = b.roof === null ? "toiture" : "pente";
    const roof =
      factor === null
        ? { needs: need }
        : {
            milli: (ground * factor) / 1000,
            detail: `${squares(ground)} au sol${over ? ", débords compris" : ""} × ${factorText.format(factor / 1000)} (pente ${slope})`,
          };
    add("charpente", roof);
    add("couverture", roof);
    const long = (b.sidesMm?.[0] ?? 0) + 2 * over;
    add(
      "gouttieres",
      b.roof === null
        ? { needs: "toiture" }
        : b.pans === 4
          ? { milli: b.perimeterMm + 8 * over, detail: "Tour du toit, débords compris" }
          : b.pans !== 2
            ? { needs: "pans" }
            : b.sidesMm
              ? { milli: 2 * long, detail: `2 × ${metres(long)}` }
              : b.guttersMm
                ? { milli: b.guttersMm, detail: "Longueur donnée" }
                : { needs: "gouttieres" },
    );
  }
  if (b.roof !== "pente") {
    const flat = b.roof === "terrasse";
    add(
      "terrasse",
      flat ? { milli: grown(-b.wallMm), detail: "Surface entre acrotères" } : { needs: "toiture" },
    );
    add(
      "releves",
      flat ? { milli: inside, detail: "Tour intérieur des acrotères" } : { needs: "toiture" },
    );
  }
  return posts;
}

/** Mesure du bâtiment et fourchette admise : deux façons justes de métrer ne font pas un écart. */
export type BuildingMeasure = {
  key: BuildingKey;
  unit: "m2" | "ml" | "m3";
  milli: number;
  /** Ce que compte au moins un métré juste : dans œuvre, ouvertures déduites… */
  lowMilli: number;
  /** Au plus : hors tout, ouvertures non déduites. Null : la mesure n'est qu'un minimum. */
  highMilli: number | null;
  detail: string;
};

/** Quantités du bâtiment qui se comparent à celles d'un DPGF (F-435), tous métiers. */
export function buildingMeasures(b: Building): BuildingMeasure[] {
  const strip = (b.perimeterMm * b.wallMm) / 1000 - (4 * b.wallMm * b.wallMm) / 1000;
  const inner = b.areaCm2 / 10 - strip;
  const opened = (b.openingsCm2 ?? 0) / 10;
  /** Ouvertures inconnues : elles expliquent jusqu'au quart d'un mur. */
  const walled = (milli: number) => (b.openingsCm2 === null ? milli * 0.75 : milli);
  const plain = b.overhangMm === null;
  const range = (key: BuildingKey, milli: number): [number, number | null] => {
    switch (key) {
      // Surlargeurs, refends et dépassements s'ajoutent au tour du bâtiment.
      case "decapage":
      case "fouilles":
      case "echafaudage":
        return [milli, null];
      case "fondations":
        return [milli - 4 * b.wallMm, null];
      case "dallage":
        return [inner, milli];
      case "plancher":
        return [inner * (b.levels - 1), milli];
      case "murs":
      case "ravalement":
        // Pignons d'un toit pas encore décrit, ou d'un bâtiment sans côtés simples.
        return [
          walled(milli),
          b.roof === "terrasse" || b.pans === 4 || (b.pans === 2 && b.sidesMm)
            ? milli + opened
            : null,
        ];
      case "doublage":
        return [walled(milli), milli + opened];
      case "cloisons":
        return [milli * 0.85, milli];
      case "charpente":
      case "couverture":
      case "gouttieres":
        return [milli, plain ? null : milli];
      case "terrasse":
        return [milli, b.areaCm2 / 10];
      case "releves":
        return [milli, b.perimeterMm];
    }
  };
  return buildingPosts(b, BUILDING_TRADES).flatMap(({ key, kind, quantityMilli, detail }) => {
    if (quantityMilli === null) return [];
    const [low, high] = range(key, quantityMilli);
    return [
      {
        key,
        unit: kind === "surface" ? "m2" : kind === "volume" ? "m3" : "ml",
        milli: quantityMilli,
        lowMilli: Math.round(low),
        highMilli: high === null ? null : Math.round(high),
        detail: detail ?? "",
      },
    ];
  });
}

/**
 * Valeurs déjà lues ailleurs, à proposer : étages et hauteur sous plafond du relevé, ouvertures
 * d'après les fenêtres comptées (à la règle du métré), hauteur des façades d'après les altitudes.
 */
export function buildingFromReading({
  rooms,
  windows,
  levels,
}: {
  rooms: readonly { name: string; level: string | null; heightMm: number | null }[];
  windows: number | null;
  levels: readonly { name: string; altitudeMm: number }[];
}): Pick<Building, "levels" | "roomMm" | "openingsCm2" | "facadeMm"> {
  const inside = rooms.filter((r) => !isOutdoorRoom(r.name));
  const heights = new Map<number, number>();
  for (const { heightMm } of inside) {
    if (heightMm) heights.set(heightMm, (heights.get(heightMm) ?? 0) + 1);
  }
  const [usual] = [...heights].sort(([a, n], [b, m]) => m - n || a - b);
  const altitude = (pattern: RegExp) =>
    levels.find((l) => pattern.test(plain(l.name)))?.altitudeMm ?? null;
  const eaves = altitude(/\b(egout|gouttieres?|acroteres?|corniche)\b/);
  const ground = altitude(/\b(rdc|rez|terrain|tn|sol fini)\b/);
  const facadeMm = eaves !== null && ground !== null ? eaves - ground : 0;
  const floors = new Set(inside.flatMap((r) => (r.level ? [plain(r.level)] : []))).size;
  return {
    levels: Math.min(10, Math.max(1, floors)),
    roomMm: usual?.[0] ?? null,
    openingsCm2: windows ? windows * TAKEOFF_RULES.windowAreaCm2 : null,
    facadeMm: facadeMm >= 1500 && facadeMm <= 60_000 ? facadeMm : null,
  };
}

/** Contour enregistré avec le bâtiment : sa page, son échelle et ses points. */
export type BuildingContour = { file: number; page: number; mmPerPx: number; points: PlanPoint[] };

/** Ce que garde un relevé (tenders.plan_building) : mesures, contour, postes décochés. */
export type SavedBuilding = {
  building: Building;
  contour: BuildingContour | null;
  off: BuildingKey[];
};

/** Bâtiment dans la forme de la base (tenders.plan_building) : `parseSavedBuilding` à l'envers. */
export const savedBuildingRow = ({ building, contour, off }: SavedBuilding) => ({
  ...building,
  contour: contour && { ...contour, points: contourText(contour.points) },
  off,
});

export function parseSavedBuilding(value: unknown): SavedBuilding | null {
  const building = parseBuilding(value);
  if (!building) return null;
  const raw = value as { contour?: unknown; off?: unknown };
  const c = (raw.contour ?? {}) as Record<string, unknown>;
  const points = typeof c.points === "string" ? markPoints(c.points) : [];
  const { file, page, mmPerPx } = c;
  return {
    building,
    contour:
      typeof file === "number" &&
      typeof page === "number" &&
      typeof mmPerPx === "number" &&
      mmPerPx > 0 &&
      points.length >= 3
        ? { file, page, mmPerPx, points }
        : null,
    off: Array.isArray(raw.off)
      ? BUILDING_KEYS.filter((k) => (raw.off as unknown[]).includes(k))
      : [],
  };
}

/** Bâtiment enregistré (tenders.plan_building), chaque valeur dans ses bornes ; sinon null. */
export function parseBuilding(value: unknown): Building | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const whole = (key: string, min: number, max: number): number | null => {
    const n = raw[key];
    return typeof n === "number" && Number.isInteger(n) && n >= min && n <= max ? n : null;
  };
  const areaCm2 = whole("areaCm2", 100, 99_999_999);
  const perimeterMm = whole("perimeterMm", 100, 9_999_999);
  if (areaCm2 === null || perimeterMm === null) return null;
  const sides = Array.isArray(raw.sidesMm) ? raw.sidesMm : [];
  const [long, short] = sides as unknown[];
  const slope = raw.slopeValue;
  return {
    areaCm2,
    perimeterMm,
    sidesMm:
      typeof long === "number" && typeof short === "number" && short > 0 && long >= short
        ? [Math.round(long), Math.round(short)]
        : null,
    wallMm: whole("wallMm", 50, 1000) ?? DEFAULT_WALL_MM,
    levels: whole("levels", 1, 10) ?? 1,
    facadeMm: whole("facadeMm", 100, 60_000),
    roomMm: whole("roomMm", 1000, 9_999),
    openingsCm2: whole("openingsCm2", 1, 99_999_999),
    partitionsMm: whole("partitionsMm", 1, 9_999_999),
    roof: raw.roof === "pente" || raw.roof === "terrasse" ? raw.roof : null,
    slopeValue:
      typeof slope === "number" && Number.isFinite(slope) && slope > 0 && slope <= 300
        ? slope
        : null,
    slopeUnit: raw.slopeUnit === "degres" ? "degres" : "pourcent",
    pans: raw.pans === 2 || raw.pans === 4 ? raw.pans : null,
    overhangMm: whole("overhangMm", 1, 3000),
    guttersMm: whole("guttersMm", 1, 9_999_999),
    trenchWidthMm: whole("trenchWidthMm", 100, 3000),
    trenchDepthMm: whole("trenchDepthMm", 100, 5000),
  };
}
