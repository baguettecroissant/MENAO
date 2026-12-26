// Lecture en détail d'un dossier de plans, passage après passage (F-392, ADR 0561) : ce que chaque
// passage ajoute aux symboles comptés, aux appareils et aux revêtements déjà relevés. Aussi lu par
// Deno (tender-sheet), qui trouve les imports par son deno.json.
import {
  countsAcrossLevels,
  levelsIn,
  pageLevels,
  type PlanPagePlace,
  replacedSymbolPages,
} from "./plan-additions";
import { finishesFromNotes, type PlanPageRole, projectPages, type RoomNotes } from "./plan-notes";
import {
  countedOnce,
  type DrawnBlocks,
  drawnLegend,
  type DrawnPage,
  drawnSymbols,
  ELECTRICAL_SYMBOLS,
  electricalPages,
  fixtureCounts,
  type FoundSymbol,
  MAX_SYMBOLS,
  mergeSymbolReadings,
  type PlanSymbol,
  type SymbolKind,
  symbolsInRooms,
  withDrawnSymbols,
} from "./plan-symbols";

const same = (a: PlanPagePlace, b: PlanPagePlace) => a.file === b.file && a.page === b.page;
const isElectrical = (s: { type: SymbolKind }) => ELECTRICAL_SYMBOLS.includes(s.type);

/** Page lue en détail : son type écrit, son rôle et les appareils qu'elle montre. */
export type PlanPageLabel = PlanPagePlace & {
  label: string;
  role: PlanPageRole;
  counts?: Record<string, number>;
};
/** Page dont les symboles sont comptés, avec la convention lue. */
export type SymbolPageEntry = PlanPagePlace & { width: number; height: number; lines: string[] };
/** Symboles lus sur une image pendant ce passage. */
export type SymbolPageRead = PlanPagePlace & {
  width: number;
  height: number;
  found: FoundSymbol[];
  zoneFound: FoundSymbol[] | null;
  legend: string[];
};
type SymbolState = { symbols: readonly PlanSymbol[]; pages: readonly SymbolPageEntry[] };

/**
 * Symboles d'électricité après un passage, et appareils vus sur chaque page lue.
 * - Une page déjà comptée n'est pas recomptée : l'artisan a pu la corriger.
 * - Une page d'un plan renvoyé corrigé remplace l'ancienne.
 * - Dès qu'un plan s'appelle « électricité », lui et ses pareils comptent seuls, comme dans une
 *   lecture en une fois (`electricalPages`).
 * - Un symbole d'un dessin AutoCAD montré sur plusieurs feuilles n'est compté qu'une fois.
 */
export function symbolsAfterPass({
  current,
  read,
  blocks,
  labels,
  traces,
}: {
  current: SymbolState;
  read: readonly SymbolPageRead[];
  /** Symboles des dessins AutoCAD : pages lues et pages déjà comptées. */
  blocks: readonly DrawnBlocks[];
  labels: readonly PlanPageLabel[];
  traces: Parameters<typeof symbolsInRooms>[1];
}): {
  symbols: PlanSymbol[];
  pages: SymbolPageEntry[];
  counts: (PlanPagePlace & { counts: Record<string, number> })[];
  /** Pages remplacées par une nouvelle version. */
  replaced: PlanPagePlace[];
} {
  const planType = (p: PlanPagePlace) => labels.find((l) => same(l, p))?.label ?? "";
  const isPower = (p: PlanPagePlace) => Number(/[eé]lectri/i.test(planType(p)));
  const merged = read.map((r) => ({
    ...r,
    symbols: mergeSymbolReadings(
      r.found,
      (r.zoneFound ?? []).filter(isElectrical),
      r.width,
      r.height,
    ),
  }));
  const project = projectPages(merged, labels);
  const inBlocks = drawnSymbols(merged, blocks);
  const on = (pages: readonly DrawnPage[], p: PlanPagePlace) =>
    pages.find((d) => same(d, p))?.symbols ?? [];

  const fresh = project.filter((r) => !current.pages.some((c) => same(c, r)));
  const before = current.pages.map((p) => ({
    ...p,
    planType: planType(p),
    electrical: current.symbols.filter((s) => same(s, p)).length,
  }));
  // Symboles du dessin déjà comptés sur une page qui reste comptée.
  const candidates = fresh.map((r) => ({
    ...r,
    planType: planType(r),
    electrical: Math.max(
      r.found.filter(isElectrical).length,
      on(inBlocks, r).filter(isElectrical).length,
    ),
  }));
  const staying = electricalPages([...before, ...candidates]);
  const settled = new Set(
    blocks
      .filter((b) => before.some((p) => same(p, b)) && staying.some((p) => same(p, b)))
      .flatMap((b) => b.blocks.flatMap((x) => x.at.map((s) => `${b.file} ${s.id}`))),
  );
  const drawn = countedOnce(
    inBlocks
      .filter((d) => fresh.some((r) => same(r, d)))
      .map((d) => ({
        ...d,
        symbols: d.symbols.filter((s) => isElectrical(s) && !settled.has(`${d.file} ${s.id}`)),
      }))
      .sort((a, b) => isPower(b) - isPower(a)),
  );
  const added = fresh
    // Une feuille du dessin dont tous les symboles sont comptés ailleurs ne compte pas.
    .filter((r) => !inBlocks.some((d) => same(d, r)) || drawn.some((d) => same(d, r)))
    .map((r) => ({
      ...r,
      planType: planType(r),
      electrical: Math.max(r.found.filter(isElectrical).length, on(drawn, r).length),
      counted: withDrawnSymbols(
        { ...r, symbols: r.symbols.filter(isElectrical) },
        on(drawn, r),
      ).map((s) => ({ ...s, file: r.file, page: r.page })),
    }));
  const replaced = replacedSymbolPages(current, {
    pages: added,
    symbols: added.flatMap((r) => r.counted),
  }).map(({ file, page }) => ({ file, page }));
  const kept = electricalPages([
    ...before.filter((p) => !replaced.some((r) => same(r, p))),
    ...added,
  ]);
  const isKept = (p: PlanPagePlace) => kept.some((k) => same(k, p));

  return {
    symbols: [
      ...current.symbols.filter(isKept),
      ...symbolsInRooms(
        added.filter(isKept).flatMap((r) => r.counted),
        traces,
      ),
    ].slice(0, MAX_SYMBOLS),
    pages: [
      ...current.pages.filter(isKept),
      ...added.filter(isKept).map((r) => ({
        file: r.file,
        page: r.page,
        width: r.width,
        height: r.height,
        lines: [...drawnLegend(on(drawn, r)).map((l) => l.slice(0, 160)), ...r.legend].slice(0, 12),
      })),
    ].sort((a, b) => a.file - b.file || a.page - b.page),
    counts: merged.map((r) => ({
      file: r.file,
      page: r.page,
      counts: fixtureCounts({
        width: r.width,
        height: r.height,
        found: withDrawnSymbols(
          { ...r, symbols: r.symbols.filter((s) => !isElectrical(s)) },
          on(inBlocks, r).filter((s) => !isElectrical(s)),
        ),
      }),
    })),
    replaced,
  };
}

/**
 * Portes, menuiseries et appareils sanitaires du projet, d'après les pages lues : les étages
 * s'additionnent, deux plans du même étage jamais. L'étage d'une page vient de ses pièces, sinon de
 * son titre.
 */
export function countsFromPages(
  pages: readonly (PlanPagePlace & { counts?: Record<string, number> })[],
  labels: readonly PlanPageLabel[],
  rooms: Parameters<typeof pageLevels>[0],
): Record<string, number> {
  const inRooms = pageLevels(rooms);
  return countsAcrossLevels(
    projectPages(pages, labels).flatMap((p) => {
      if (!p.counts) return [];
      const levels = inRooms(p.file, p.page);
      const title = labels.find((l) => same(l, p))?.label;
      return [{ levels: levels.length ? levels : levelsIn(title), counts: p.counts }];
    }),
  );
}

type RoomFinishes = {
  floor: string | null;
  walls: string | null;
  ceiling: string | null;
  tileHeightMm: number | null;
  floorNote: string | null;
  wallsNote: string | null;
  ceilingNote: string | null;
};

/**
 * Revêtements écrits, pour les pièces où ils manquent : un choix ou une note déjà au relevé reste.
 * Rend les pièces à compléter, par position.
 */
export function finishesToAdd(
  rooms: readonly (RoomFinishes & { position: number })[],
  notes: readonly (RoomNotes | null)[],
) {
  return rooms.flatMap((room, i) => {
    const read = notes[i];
    // « Rien à faire » a été choisi par l'artisan : la pièce est réglée.
    if (!read || [room.floor, room.walls, room.ceiling].includes("aucun")) return [];
    const found = finishesFromNotes(read);
    const next = {
      position: room.position,
      floorNote: room.floorNote ?? (read.floor || null),
      wallsNote: room.wallsNote ?? (read.walls || null),
      ceilingNote: room.ceilingNote ?? (read.ceiling || null),
      floor: room.floor ?? found.floor,
      walls: room.walls ?? found.walls,
      ceiling: room.ceiling ?? found.ceiling,
      tileHeightMm: room.walls === null ? found.tileHeightMm : room.tileHeightMm,
    };
    const changed = (Object.keys(next) as (keyof typeof next)[]).some(
      (k) => next[k] !== room[k as keyof typeof room],
    );
    return changed ? [next] : [];
  });
}
