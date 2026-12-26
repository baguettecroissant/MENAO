// Plan métré (F-386, ADR 0555) : ce que MENAO a mesuré, remis sur le plan de l'architecte. Une vue
// par sujet (surfaces, sols, électricité, mesures prises à la main), avec son récapitulatif. Ce
// fichier choisit quoi montrer et où ; packages/documents en fait un PDF.
import {
  pairTraces,
  planNameKey,
  type PlanMarkKind,
  type PlanPoint,
  type PlanTrace,
} from "./plan-measure";
import { ELECTRICAL_SYMBOLS, type SymbolKind } from "./plan-symbols";
import type { FloorFinish } from "./plan-takeoff";

export const ROOM_USES = ["principale", "chambre", "eau", "circulation", "annexe"] as const;
export type RoomUse = (typeof ROOM_USES)[number];

/** Familles de symboles comptées ensemble, comme à l'écran « Ce qu'il y a à faire ». */
export const SYMBOL_GROUPS = [
  "point_lumineux",
  "spot",
  "prise",
  "prise_specialisee",
  "interrupteur",
  "autre",
] as const;
export type SymbolGroup = (typeof SYMBOL_GROUPS)[number];

const GROUP_OF: Partial<Record<SymbolKind, SymbolGroup>> = {
  point_lumineux: "point_lumineux",
  applique: "point_lumineux",
  spot: "spot",
  prise: "prise",
  prise_specialisee: "prise_specialisee",
  interrupteur: "interrupteur",
  commande_volet: "interrupteur",
};
export const symbolGroup = (kind: SymbolKind): SymbolGroup => GROUP_OF[kind] ?? "autre";

export type PlanSheetRoom = {
  name: string;
  level: string | null;
  areaCm2: number | null;
  perimeterMm: number | null;
  /** Fichier et page du plan où la pièce a été lue, à partir de 1. */
  file: number | null;
  page: number | null;
  wet: boolean;
  floor: FloorFinish | null;
  /** « estime » : surface tirée d'un contour calé sur les cotes, à vérifier. */
  source: string;
};

export type PlanSheetInput = {
  rooms: readonly PlanSheetRoom[];
  traces: readonly PlanTrace[];
  symbols: readonly {
    file: number;
    page: number;
    type: SymbolKind;
    x: number;
    y: number;
    room: string | null;
  }[];
  /** Taille des images des pages comptées. */
  symbolPages: readonly { file: number; page: number; width: number; height: number }[];
  /** Mesures tracées à la main (tenders.plan_marks). */
  marks: readonly {
    kind: PlanMarkKind;
    name: string;
    file: number;
    page: number;
    points: string;
  }[];
  /** Ouvrages nés de ces mesures : ils en portent la quantité. */
  works: readonly { name: string; quantityMilli: number | null; source: string }[];
};

export type PlanSheetShape = {
  points: PlanPoint[];
  /** Repère reporté dans le tableau, et sa place dans la pièce. */
  number: number;
  at: PlanPoint;
  group: string;
};
export type PlanSheetRow = {
  number: number;
  name: string;
  level: string | null;
  areaCm2: number | null;
  perimeterMm: number | null;
  group: string;
  estimated: boolean;
};

export type PlanWindow = { x: number; y: number; width: number; height: number };

type Base = {
  /** Page du plan (à partir de 1) et taille de son image, en pixels. */
  file: number;
  page: number;
  width: number;
  height: number;
  /** Millimètres réels par pixel ; null si le plan n'a pas d'échelle. */
  mmPerPx: number | null;
  /** Mesures tirées du dessin AutoCAD : exactes. */
  exact: boolean;
  /** Partie de la page à montrer : ce qui est mesuré et ses abords, sans le vide autour. */
  window: PlanWindow;
};
export type PlanSheetView = Base &
  (
    | {
        kind: "surfaces" | "sols";
        shapes: PlanSheetShape[];
        rows: PlanSheetRow[];
        /** Total par famille, dans l'ordre d'affichage. */
        totals: { group: string; areaCm2: number }[];
      }
    | {
        kind: "electricite";
        dots: (PlanPoint & { group: SymbolGroup })[];
        groups: SymbolGroup[];
        /** Compte de chaque famille de `groups`, pièce par pièce ; nom null : hors des pièces. */
        rows: { name: string | null; counts: number[] }[];
      }
    | {
        kind: "mesures";
        marks: { kind: PlanMarkKind; number: number; points: PlanPoint[] }[];
        rows: { number: number; name: string; kind: PlanMarkKind; quantityMilli: number | null }[];
      }
  );

const words = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Usage d'une pièce d'après son nom, pour la couleur : jamais une donnée du devis. */
export function roomUse(name: string, wet = false): RoomUse {
  const n = words(name);
  if (/\b(cuisine|kitchenette|sejour|salon|salle a manger)\b/.test(n)) return "principale";
  if (
    wet ||
    /\b(wc|w c|sdb|sde|salles? (de )?(bains?|eau|d eau|douches?)|sanitaires?|toilettes?|douches?|buanderie|lingerie)\b/.test(
      n,
    )
  ) {
    return "eau";
  }
  if (/\b(chambres?|ch|suite|dortoir)\b/.test(n)) return "chambre";
  if (
    /\b(entree|hall|couloirs?|degagements?|dgt|paliers?|circulations?|sas|vestibule|escaliers?)\b/.test(
      n,
    )
  ) {
    return "circulation";
  }
  if (
    /\b(garage|cave|cellier|locaux|local|rangements?|placards?|dressing|reserve|stock|technique|combles|grenier|terrasse|balcon|loggia|veranda|abri)\b/.test(
      n,
    )
  ) {
    return "annexe";
  }
  return "principale";
}

const parsePoints = (text: string): PlanPoint[] =>
  text
    .trim()
    .split(/\s+/)
    .map((part) => part.split(",").map(Number))
    .filter((xy): xy is [number, number] => xy.length === 2 && xy.every(Number.isFinite))
    .map(([x, y]) => ({ x, y }));

function inside(p: PlanPoint, ring: readonly PlanPoint[]): boolean {
  let hit = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      hit = !hit;
  });
  return hit;
}

/** Distance d'un point au bord le plus proche. */
function clearance(p: PlanPoint, ring: readonly PlanPoint[]): number {
  let best = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t = length ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy));
  });
  return best;
}

/**
 * Place d'un repère dans une pièce : le coin en haut à gauche, où il ne cache ni le nom ni la
 * surface écrits au milieu ; dans une pièce trop étroite, là où il y a le plus de place.
 */
export function badgeSpot(ring: readonly PlanPoint[], radius: number): PlanPoint {
  const xs = ring.map((p) => p.x);
  const ys = ring.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const steps = 28;
  let corner: { p: PlanPoint; d: number } | null = null;
  let widest = { p: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, d: -1 };
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const p = { x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * j) / steps };
      if (!inside(p, ring)) continue;
      const room = clearance(p, ring);
      if (room > widest.d) widest = { p, d: room };
      const d = Math.hypot(p.x - x0, p.y - y0);
      if (room >= radius * 1.4 && (!corner || d < corner.d)) corner = { p, d };
    }
  }
  return (corner ?? widest).p;
}

/** Proportions de la place donnée au plan dans le document (A4 couché, tableau à droite). */
const FRAME_RATIO = 1.17;

/**
 * Cadrage sur ce qui est mesuré, avec une marge pour les murs et les cotes ; élargi aux proportions
 * du cadre. La page entière quand le plan la remplit déjà.
 */
export function planWindow(
  size: { width: number; height: number },
  points: readonly PlanPoint[],
): PlanWindow {
  const whole = { x: 0, y: 0, width: size.width, height: size.height };
  if (points.length === 0) return whole;
  const margin = Math.max(size.width, size.height) * 0.06;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const span = (values: number[], full: number, wanted: number) => {
    const low = Math.max(0, Math.min(...values) - margin);
    const high = Math.min(full, Math.max(...values) + margin);
    const length = Math.min(full, Math.max(high - low, wanted));
    const start = Math.min(Math.max(0, (low + high - length) / 2), full - length);
    return { start: Math.round(start), length: Math.round(length) };
  };
  // Un seul symbole ne doit pas remplir la page : un quart du plan au moins.
  const w0 = span(xs, size.width, size.width / 4).length;
  const h0 = span(ys, size.height, size.height / 4).length;
  const w = span(xs, size.width, Math.max(w0, h0 * FRAME_RATIO));
  const h = span(ys, size.height, Math.max(h0, w0 / FRAME_RATIO));
  if (w.length * h.length > size.width * size.height * 0.75) return whole;
  return { x: w.start, y: h.start, width: w.length, height: h.length };
}

const FLOOR_ORDER: readonly FloorFinish[] = [
  "carrelage",
  "parquet",
  "sol_souple",
  "parquet_poncer",
  "existant_nettoyer",
];

/** Vues du plan métré, page par page ; vide si rien n'est placé sur les plans. */
export function planSheetViews(input: PlanSheetInput): PlanSheetView[] {
  const { rooms, traces, symbols, symbolPages, marks, works } = input;
  // Contour de chaque pièce : tracé à la main d'abord, sinon celui du dessin ou de la lecture.
  const paired = pairTraces(
    rooms.map((r) => ({ name: r.name, file: r.file, page: r.page, areaCm2: r.areaCm2 })),
    traces,
  );
  const latest = [...marks].reverse();
  const placed = rooms.flatMap((room, i) => {
    const drawn = latest.find(
      (m) =>
        m.kind === "surface" &&
        planNameKey(m.name) === planNameKey(room.name) &&
        (room.file === null || (m.file === room.file && m.page === (room.page ?? 1))),
    );
    const trace = paired[i];
    const byHand = drawn && (room.source === "trace" || !trace);
    if (byHand)
      return [{ room, file: drawn.file, page: drawn.page, points: parsePoints(drawn.points) }];
    return trace
      ? [{ room, file: trace.file, page: trace.page, points: parsePoints(trace.contour) }]
      : [];
  });
  const quantities = marks.filter((m) => m.kind !== "surface");
  const electrical = symbols.filter((s) => ELECTRICAL_SYMBOLS.includes(s.type));

  const pages = new Map<string, { file: number; page: number }>();
  for (const p of [...placed, ...electrical, ...quantities]) {
    pages.set(`${p.file}:${p.page}`, { file: p.file, page: p.page });
  }
  return [...pages.values()]
    .sort((a, b) => a.file - b.file || a.page - b.page)
    .flatMap(({ file, page }): PlanSheetView[] => {
      const here = (p: { file: number; page?: number }) =>
        p.file === file && (p.page ?? 1) === page;
      const trace = traces.find(here);
      const size = trace ?? symbolPages.find(here);
      // Page dont la taille de l'image n'est pas connue : rien ne peut y être placé.
      if (!size) return [];
      const found = placed.filter((p) => here(p) && p.points.length >= 3);
      const base: Base = {
        file,
        page,
        width: size.width,
        height: size.height,
        mmPerPx: trace ? trace.umPerPx / 1000 : null,
        exact: trace?.origin === "dwg",
        window: planWindow(size, [
          ...found.flatMap((p) => p.points),
          ...electrical.filter(here),
          ...quantities.filter(here).flatMap((m) => parsePoints(m.points)),
        ]),
      };
      const views: PlanSheetView[] = [];
      const radius = Math.max(size.width, size.height) * 0.011;
      const roomView = (
        kind: "surfaces" | "sols",
        order: readonly string[],
        group: (room: PlanSheetRoom) => string | null,
      ): PlanSheetView | null => {
        const list = found.flatMap((p) => {
          const g = group(p.room);
          return g ? [{ ...p, group: g }] : [];
        });
        if (list.length === 0) return null;
        const totals = order.flatMap((g) => {
          const areaCm2 = list.reduce(
            (sum, p) => sum + (p.group === g ? (p.room.areaCm2 ?? 0) : 0),
            0,
          );
          return areaCm2 > 0 ? [{ group: g, areaCm2 }] : [];
        });
        return {
          ...base,
          kind,
          shapes: list.map((p, i) => ({
            points: p.points,
            number: i + 1,
            at: badgeSpot(p.points, radius),
            group: p.group,
          })),
          rows: list.map(({ room, group: g }, i) => ({
            number: i + 1,
            name: room.name,
            level: room.level,
            areaCm2: room.areaCm2,
            perimeterMm: room.perimeterMm,
            group: g,
            estimated: room.source === "estime",
          })),
          totals,
        };
      };
      const surfaces = roomView("surfaces", ROOM_USES, (r) => roomUse(r.name, r.wet));
      if (surfaces) views.push(surfaces);
      const sols = roomView("sols", FLOOR_ORDER, (r) =>
        r.floor && r.floor !== "aucun" ? r.floor : null,
      );
      if (sols) views.push(sols);

      const dots = electrical
        .filter(here)
        .map((s) => ({ x: s.x, y: s.y, group: symbolGroup(s.type), room: s.room }));
      if (dots.length > 0) {
        const groups = SYMBOL_GROUPS.filter((g) => dots.some((d) => d.group === g));
        const names = [...new Set(dots.map((d) => d.room))].sort((a, b) =>
          a === null ? 1 : b === null ? -1 : a.localeCompare(b, "fr", { numeric: true }),
        );
        views.push({
          ...base,
          kind: "electricite",
          dots: dots.map(({ x, y, group }) => ({ x, y, group })),
          groups,
          rows: names.map((name) => ({
            name,
            counts: groups.map((g) => dots.filter((d) => d.room === name && d.group === g).length),
          })),
        });
      }
      const measured = quantities.filter(here);
      if (measured.length > 0) {
        views.push({
          ...base,
          kind: "mesures",
          marks: measured.map((m, i) => ({
            kind: m.kind,
            number: i + 1,
            points: parsePoints(m.points),
          })),
          rows: measured.map((m, i) => ({
            number: i + 1,
            name: m.name,
            kind: m.kind,
            quantityMilli:
              works.find((w) => w.source === "trace" && planNameKey(w.name) === planNameKey(m.name))
                ?.quantityMilli ?? null,
          })),
        });
      }
      return views;
    });
}
