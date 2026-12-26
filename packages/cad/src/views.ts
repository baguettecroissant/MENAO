import { apply, boxHeight, boxWidth, emptyBox, extend, isBox, multiply, scaleOf } from "./geometry";
import { type RoomLabel, roomLabels } from "./labels";
import { findRooms, type RoomSearch } from "./rooms";
import { boxOf, points } from "./shapes";
import type {
  Box,
  CadDrawing,
  CadRoom,
  CadShape,
  CadSymbol,
  CadViewport,
  Matrix,
  Pt,
} from "./types";
import { guessUnit, unitFromAreas } from "./units";

export const MAX_PAGES = 12;
/** Marge autour d'une vue et bandeau du bas, en points PDF. */
const MARGIN = 24;
const FOOTER = 20;
const PT_PER_MM = 72 / 25.4;
/** Format d'une page : A1 au plus. */
const MAX_SIDE = 841 * PT_PER_MM;
const MAX_OTHER = 594 * PT_PER_MM;

/** Page du PDF : tracés placés, pièces mesurées et échelle. */
export type CadPage = {
  title: string;
  width: number;
  height: number;
  /** Millimètres réels par point (échelle principale) ; null pour une page sans vue du dessin. */
  mmPerPt: number | null;
  scaleLabel: string | null;
  layers: { shapes: readonly CadShape[]; matrix: Matrix; clip: Box | null }[];
  rooms: { room: CadRoom; contour: Pt[] }[];
  symbols: { symbol: CadSymbol; at: Pt }[];
};

type Group = {
  box: Box;
  shapes: CadShape[];
  labels: RoomLabel[];
  rooms: CadRoom[];
  symbols: CadSymbol[];
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Dessins séparés de l'espace objet : les tracés distants de moins de 1,5 m vont ensemble. */
export function groupShapes(shapes: readonly CadShape[], unit: number): CadShape[][] {
  const cell = 500 / unit;
  const reach = 3;
  const cells = new Map<string, number>();
  const parent: number[] = [];
  const root = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] ?? r;
    while (parent[i] !== r) {
      const next = parent[i] ?? r;
      parent[i] = r;
      i = next;
    }
    return r;
  };
  const where: string[] = [];
  const coords: [number, number][] = [];
  for (const shape of shapes) {
    const list = points(shape);
    let first = "";
    list.forEach((p, i) => {
      const q = list[i + 1] ?? (shape.kind === "line" && !shape.closed ? p : (list[0] ?? p));
      const steps = Math.min(2000, Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / cell)));
      for (let k = 0; k < steps; k++) {
        const x = Math.floor((p.x + ((q.x - p.x) * k) / steps) / cell);
        const y = Math.floor((p.y + ((q.y - p.y) * k) / steps) / cell);
        const key = `${x},${y}`;
        first ||= key;
        let id = cells.get(key);
        if (id === undefined) {
          id = parent.length;
          parent.push(id);
          coords.push([x, y]);
          cells.set(key, id);
        }
        // Un même tracé ne coupe jamais une vue en deux.
        const start = cells.get(first);
        if (start !== undefined) parent[root(id)] = root(start);
      }
    });
    where.push(first);
  }
  coords.forEach(([x, y], id) => {
    for (let dx = 0; dx <= reach; dx++) {
      for (let dy = dx === 0 ? 1 : -reach; dy <= reach; dy++) {
        const other = cells.get(`${x + dx},${y + dy}`);
        if (other !== undefined) parent[root(other)] = root(id);
      }
    }
  });
  const groups = new Map<number, CadShape[]>();
  shapes.forEach((shape, i) => {
    const id = cells.get(where[i] ?? "");
    if (id === undefined) return;
    const list = groups.get(root(id));
    if (list) list.push(shape);
    else groups.set(root(id), [shape]);
  });
  return mergeContained([...groups.values()]);
}

/** Vue entourée par une autre (cadre d'une planche) : les deux n'en font qu'une. */
function mergeContained(groups: CadShape[][]): CadShape[][] {
  const items = groups
    .map((shapes) => ({ shapes, box: boxOf(shapes) }))
    .filter((g) => isBox(g.box))
    .sort((a, b) => boxWidth(b.box) * boxHeight(b.box) - boxWidth(a.box) * boxHeight(a.box));
  const kept: typeof items = [];
  for (const item of items) {
    const host = kept.find(
      ({ box }) =>
        Math.min(box.maxX, item.box.maxX) - Math.max(box.minX, item.box.minX) >=
          0.8 * boxWidth(item.box) &&
        Math.min(box.maxY, item.box.maxY) - Math.max(box.minY, item.box.minY) >=
          0.8 * boxHeight(item.box),
    );
    if (host) for (const s of item.shapes) host.shapes.push(s);
    else kept.push(item);
  }
  return kept.map((g) => g.shapes);
}

/** Titre d'une vue : le plus grand texte qui nomme un plan, un niveau, une coupe, une façade. */
function viewTitle(shapes: readonly CadShape[]): string {
  let best = "";
  let height = 0;
  for (const s of shapes) {
    if (s.kind !== "text" || s.soft || s.height <= height) continue;
    const line = s.lines.filter(Boolean).join(" ").trim();
    if (line.length > 60) continue;
    if (
      /\b(plan|niveau|rdc|rez|etage|r ?\+ ?\d|sous-sol|coupe|facade|elevation|toiture)/.test(
        fold(line),
      )
    ) {
      best = line;
      height = s.height;
    }
  }
  return best;
}

const inMm = (box: Box, unit: number): Box => ({
  minX: box.minX * unit,
  minY: box.minY * unit,
  maxX: box.maxX * unit,
  maxY: box.maxY * unit,
});

/** Un symbole tient dans 3 m ; plus grand, c'est un bloc qui porte tout un plan. */
const SYMBOL_MM = 3000;
/** Un luminaire de façade est à moins de 1,5 m des pièces ; plus loin, c'est la légende. */
const LEGEND_MM = 1500;

/** Symboles d'une vue : ni ceux de la légende, ni ceux dessinés à l'intérieur d'un autre symbole. */
function symbolsOf(
  symbols: readonly CadSymbol[],
  rooms: readonly CadRoom[],
  unit: number,
): CadSymbol[] {
  const small = (s: CadSymbol) => s.size * unit <= SYMBOL_MM;
  const box = emptyBox();
  for (const room of rooms) for (const p of room.contour) extend(box, p);
  return symbols.filter((s) => {
    if (!small(s)) return false;
    for (let p = s.parent; p; p = p.parent) if (p.kind && small(p)) return false;
    return !isBox(box) || within(box, { x: s.at.x * unit, y: s.at.y * unit }, LEGEND_MM);
  });
}

function searchGroups(
  drawing: CadDrawing,
  unit: number,
): { groups: Group[]; pairs: RoomSearch["pairs"] } {
  const pairs: RoomSearch["pairs"] = [];
  const groups = groupShapes(drawing.shapes, unit).map((shapes): Group => {
    const box = boxOf(shapes);
    const labels = roomLabels(shapes).map((l) => ({
      ...l,
      at: { x: l.at.x * unit, y: l.at.y * unit },
      height: l.height * unit,
    }));
    const search = findRooms({ shapes, arcs: drawing.arcs }, unit, inMm(box, unit), labels);
    pairs.push(...search.pairs);
    const marks = new Set(shapes);
    const symbols = drawing.symbols.filter((s) => marks.has(s.mark));
    return {
      box,
      shapes,
      labels,
      rooms: search.rooms,
      symbols: symbolsOf(symbols, search.rooms, unit),
    };
  });
  return { groups, pairs };
}

/** Échelles usuelles d'un plan : la plus grande qui tient dans une page A1. */
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000, 2000, 5000];

function fits(width: number, height: number): boolean {
  const long = Math.max(width, height) + 2 * MARGIN + FOOTER;
  const short = Math.min(width, height) + 2 * MARGIN + FOOTER;
  return long <= MAX_SIDE && short <= MAX_OTHER;
}

/** Page d'une vue de l'espace objet, à une échelle usuelle. */
function groupPage(group: Group, unit: number, index: number): CadPage {
  const w = boxWidth(group.box) * unit;
  const h = boxHeight(group.box) * unit;
  const scale =
    SCALES.find((s) => fits((w / s) * PT_PER_MM, (h / s) * PT_PER_MM)) ??
    Math.ceil(Math.max(w, h) / 800 / 1000) * 1000;
  const k = (unit / scale) * PT_PER_MM;
  const matrix: Matrix = [
    k,
    0,
    0,
    k,
    MARGIN - group.box.minX * k,
    MARGIN + FOOTER - group.box.minY * k,
  ];
  const width = Math.max(200, boxWidth(group.box) * k + 2 * MARGIN);
  const height = Math.max(200, boxHeight(group.box) * k + 2 * MARGIN + FOOTER);
  return {
    title: viewTitle(group.shapes) || `Vue ${index + 1}`,
    width,
    height,
    mmPerPt: scale / PT_PER_MM,
    scaleLabel: `1/${scale}`,
    layers: [{ shapes: group.shapes, matrix, clip: null }],
    rooms: group.rooms.map((room) => ({
      room,
      contour: room.contour.map((p) => apply(matrix, { x: p.x / unit, y: p.y / unit })),
    })),
    symbols: group.symbols.map((symbol) => ({ symbol, at: apply(matrix, symbol.at) })),
  };
}

const visible = (v: CadViewport, s: CadShape) =>
  !v.frozen.has(s.layer) && !s.chain.some((l) => v.frozen.has(l));

const within = (box: Box, p: Pt, slack = 0) =>
  p.x >= box.minX - slack &&
  p.x <= box.maxX + slack &&
  p.y >= box.minY - slack &&
  p.y <= box.maxY + slack;

/** Pages des présentations du dessin, telles que l'architecte les imprime. */
function layoutPages(
  drawing: CadDrawing,
  unit: number,
  rooms: readonly CadRoom[],
  symbols: readonly CadSymbol[],
): CadPage[] {
  return drawing.layouts.flatMap((layout): CadPage[] => {
    const box = boxOf(layout.shapes);
    for (const v of layout.viewports) {
      extend(box, { x: v.box.minX, y: v.box.minY });
      extend(box, { x: v.box.maxX, y: v.box.maxY });
    }
    if (!isBox(box) || boxWidth(box) <= 0 || boxHeight(box) <= 0) return [];
    if (layout.viewports.length === 0 && layout.shapes.length < 5) return [];
    const side = Math.max(boxWidth(box), boxHeight(box));
    // Une unité de la feuille vaut un millimètre ; sinon la page est ramenée à un A2.
    const k = side >= 150 && side <= 1300 ? PT_PER_MM : (594 * PT_PER_MM) / side;
    const page: Matrix = [k, 0, 0, k, MARGIN - box.minX * k, MARGIN + FOOTER - box.minY * k];
    const layers: CadPage["layers"] = [{ shapes: layout.shapes, matrix: page, clip: null }];
    const placed: CadPage["rooms"] = [];
    const posed: CadPage["symbols"] = [];
    // Échelles de la page, avec leurs pièces et la place qu'elles occupent.
    const scales = new Map<number, { rooms: number; area: number; mmPerPt: number }>();
    for (const v of layout.viewports) {
      const matrix = multiply(page, v.matrix);
      const low = apply(page, { x: v.box.minX, y: v.box.minY });
      const high = apply(page, { x: v.box.maxX, y: v.box.maxY });
      const clip = { minX: low.x, minY: low.y, maxX: high.x, maxY: high.y };
      const shapes = drawing.shapes.filter((s) => {
        if (!visible(v, s)) return false;
        const b = emptyBox();
        for (const p of points(s)) extend(b, apply(matrix, p));
        return (
          b.maxX >= clip.minX && b.minX <= clip.maxX && b.maxY >= clip.minY && b.minY <= clip.maxY
        );
      });
      if (shapes.length === 0) continue;
      layers.push({ shapes, matrix, clip });
      const mmPerPt = unit / scaleOf(matrix);
      const shown = rooms.flatMap((room) => {
        // Une même pièce vue par deux fenêtres n'est comptée qu'une fois.
        if (placed.some((p) => p.room === room)) return [];
        const contour = room.contour.map((p) => apply(matrix, { x: p.x / unit, y: p.y / unit }));
        return contour.every((p) => within(clip, p, 2)) ? [{ room, contour }] : [];
      });
      placed.push(...shown);
      for (const symbol of symbols) {
        const at = apply(matrix, symbol.at);
        if (!visible(v, symbol.mark) || !within(clip, at)) continue;
        if (!posed.some((p) => p.symbol === symbol)) posed.push({ symbol, at });
      }
      const key = Math.round(mmPerPt * 1000);
      const scale = scales.get(key) ?? { rooms: 0, area: 0, mmPerPt };
      scale.rooms += shown.length;
      scale.area += (clip.maxX - clip.minX) * (clip.maxY - clip.minY);
      scales.set(key, scale);
    }
    // Vues à des échelles différentes : la page retient celle qui porte le plus de pièces.
    const main = [...scales.values()].sort((a, b) => b.rooms - a.rooms || b.area - a.area)[0];
    const mmPerPt = main?.mmPerPt ?? null;
    const ratio = mmPerPt === null ? null : mmPerPt * PT_PER_MM;
    return [
      {
        title: layout.name,
        width: boxWidth(box) * k + 2 * MARGIN,
        height: boxHeight(box) * k + 2 * MARGIN + FOOTER,
        mmPerPt,
        scaleLabel:
          scales.size === 1 && ratio !== null && ratio >= 1 ? `1/${Math.round(ratio)}` : null,
        layers,
        rooms: placed,
        symbols: posed,
      },
    ];
  });
}

/** Ordre de lecture : de haut en bas, puis de gauche à droite. */
function readingOrder(groups: readonly Group[]): Group[] {
  const rows: Group[][] = [];
  for (const group of [...groups].sort((a, b) => b.box.maxY - a.box.maxY)) {
    const row = rows.find((r) => {
      const first = r[0];
      return first && (group.box.minY + group.box.maxY) / 2 > first.box.minY;
    });
    if (row) row.push(group);
    else rows.push([group]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.box.minX - b.box.minX));
}

export type CadViews = { unit: number; pages: CadPage[]; rooms: CadRoom[]; labels: number };

/** Met le dessin en pages et y mesure les pièces. */
export function cadViews(drawing: CadDrawing): CadViews {
  let unit = guessUnit(drawing);
  let { groups, pairs } = searchGroups(drawing, unit);
  const corrected = unitFromAreas(unit, pairs);
  if (corrected !== null) {
    unit = corrected;
    ({ groups, pairs } = searchGroups(drawing, unit));
  }
  const rooms = groups.flatMap((g) => g.rooms);
  const labels = groups.flatMap((g) => g.labels);
  const symbols = groups.flatMap((g) => g.symbols);
  const layouts = layoutPages(drawing, unit, rooms, symbols).slice(0, MAX_PAGES);
  // Présentations : retenues si elles montrent l'essentiel des pièces du dessin.
  const seen = labels.filter((l) =>
    drawing.layouts.some((layout) =>
      layout.viewports.some((v) =>
        within(v.box, apply(v.matrix, { x: l.at.x / unit, y: l.at.y / unit })),
      ),
    ),
  ).length;
  const content = layouts.filter((p) => p.layers.length > 1);
  const useLayouts = labels.length ? seen >= 0.6 * labels.length : content.length > 0;
  if (useLayouts && layouts.length) return { unit, pages: layouts, rooms, labels: labels.length };

  const kept = groups
    .filter((g) => g.shapes.length >= 5 || g.labels.length > 0)
    .sort(
      (a, b) =>
        b.labels.length * 1000 + b.shapes.length - (a.labels.length * 1000 + a.shapes.length),
    )
    .slice(0, MAX_PAGES);
  const pages = readingOrder(kept.length ? kept : groups.slice(0, MAX_PAGES)).map((g, i) =>
    groupPage(g, unit, i),
  );
  return { unit, pages: pages.length ? pages : layouts, rooms, labels: labels.length };
}
