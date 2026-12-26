// Fichiers d'un appel d'offres créé depuis les plans : plans déposés, pages de PDF rendues en images
// et zones agrandies, téléchargés du bucket privé avec la clé serveur une fois l'accès vérifié.
import type { SupabaseClient } from "@supabase/supabase-js";
import { type CadSheet, readCadSheet } from "../../../packages/core/src/cad-sheet.ts";
import type { PlanPagePlace } from "../../../packages/core/src/plan-additions.ts";
import { MAX_PLAN_BYTES, MAX_TILES_PER_READING } from "../../../packages/core/src/plan-tiles.ts";
import type { PlanFile, PlanFileTile } from "./plan.ts";

/** Photo envoyée au modèle : 5 Mo au plus (le navigateur la réduit avant l'envoi). */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PAGE_IMAGES = 24;

const MAGIC: Record<PlanFile["kind"], number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46, 0x2d],
  jpg: [0xff, 0xd8, 0xff],
  png: [0x89, 0x50, 0x4e, 0x47],
};

/** Plan déposé, tel qu'enregistré dans `tenders.plan_files`. */
export type PlanEntry = {
  path: string;
  kind: PlanFile["kind"];
  tiles: Record<string, unknown>[];
  pages: { path: string; page: number }[];
  pageCount: number | null;
  symbolZones: PlanZone[];
};
/** Image d'une page de plan : une photo, ou une page de PDF rendue par le navigateur. */
export type PlanImage = PlanPagePlace & {
  bytes: Uint8Array;
  mediaType: "image/jpeg" | "image/png";
};
/** Zone agrandie d'une page (ADR 0338), en pixels de l'image de la page. */
export type PlanZone = PlanPagePlace & { path: string; x: number; y: number; w: number; h: number };
export type FileProblem = { status: "unreadable" | "not_found" | "too_large"; http: number };

const records = (value: unknown) =>
  Array.isArray(value)
    ? (value as (Record<string, unknown> | null)[]).filter((v) => v !== null)
    : [];
const isWhole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

/** Plans déposés, dans l'ordre ; null si l'un d'eux n'a pas la forme attendue. */
export function planEntries(value: unknown): PlanEntry[] | null {
  const out: PlanEntry[] = [];
  for (const [i, f] of records(value).entries()) {
    const kind = f.kind === "pdf" || f.kind === "jpg" || f.kind === "png" ? f.kind : null;
    if (!kind || typeof f.path !== "string") return null;
    out.push({
      path: f.path,
      kind,
      tiles: kind === "pdf" ? [] : records(f.tiles).slice(0, 6),
      pages:
        kind === "pdf"
          ? records(f.pages)
              .slice(0, MAX_PAGE_IMAGES)
              .flatMap((p) =>
                typeof p.path === "string" && isWhole(p.page)
                  ? [{ path: p.path, page: p.page }]
                  : [],
              )
          : [],
      pageCount: isWhole(f.pageCount) ? f.pageCount : null,
      symbolZones: records(f.symbolZones)
        .slice(0, 48)
        .flatMap(({ path, page, x, y, w, h }) =>
          typeof path === "string" &&
          isWhole(page) &&
          isWhole(x) &&
          isWhole(y) &&
          isWhole(w) &&
          isWhole(h) &&
          w > 0 &&
          h > 0
            ? [{ file: i + 1, page, path, x, y, w, h }]
            : [],
        ),
    });
  }
  return out;
}

async function download(admin: SupabaseClient, path: string): Promise<Uint8Array | null> {
  const { data } = await admin.storage.from("tender-files").download(path);
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}

/** Signature du fichier : le bucket n'a vérifié que le type annoncé par le navigateur. */
const hasMagic = (bytes: Uint8Array, kind: PlanFile["kind"]) =>
  MAGIC[kind].every((byte, i) => bytes[i] === byte);

/** Image JPEG du bucket ; null si elle manque, est trop lourde ou abîmée. */
export async function planJpeg(admin: SupabaseClient, path: string): Promise<Uint8Array | null> {
  const bytes = await download(admin, path);
  return bytes && bytes.length <= MAX_PHOTO_BYTES && hasMagic(bytes, "jpg") ? bytes : null;
}

/**
 * Plans à lire en entier : tous ceux du dossier, ou ceux qui viennent d'y être ajoutés (`from` :
 * nombre de plans déjà lus). Un dessin AutoCAD converti porte ses mesures dans son PDF (ADR 0554).
 */
export async function loadPlanFiles(
  admin: SupabaseClient,
  entries: readonly PlanEntry[],
  from: number,
): Promise<{ files: PlanFile[] } | FileProblem> {
  const files: PlanFile[] = [];
  let total = 0;
  let zoneCount = 0;
  for (const entry of entries.slice(from)) {
    const bytes = await download(admin, entry.path);
    if (!bytes) return { status: "not_found", http: 404 };
    total += bytes.length;
    if (total > MAX_PLAN_BYTES || (entry.kind !== "pdf" && bytes.length > MAX_PHOTO_BYTES)) {
      return { status: "too_large", http: 413 };
    }
    if (!hasMagic(bytes, entry.kind)) return { status: "unreadable", http: 422 };
    // Zones agrandies d'une photo (ADR 0325) : lues tant que la requête garde sa taille ; une zone
    // manquante ou abîmée est laissée de côté, la vue d'ensemble suffit à lire le plan.
    const tiles: PlanFileTile[] = [];
    for (const zone of entry.tiles) {
      const [col, row, cols, rows] = [zone.col, zone.row, zone.cols, zone.rows].map((n) =>
        isWhole(n) && n >= 1 && n <= 3 ? n : null,
      );
      if (typeof zone.path !== "string" || !col || !row || !cols || !rows) continue;
      if (zoneCount >= MAX_TILES_PER_READING) break;
      const tile = await planJpeg(admin, zone.path);
      if (!tile) continue;
      if (total + tile.length > MAX_PLAN_BYTES) break;
      total += tile.length;
      zoneCount++;
      tiles.push({ col, row, cols, rows, bytes: tile });
    }
    files.push({
      kind: entry.kind,
      bytes,
      tiles,
      drawing: entry.kind === "pdf" ? readCadSheet(bytes) : null,
    });
  }
  return { files };
}

/** Images des pages demandées ; une page manquante ou abîmée est laissée de côté. */
export async function loadPlanImages(
  admin: SupabaseClient,
  entries: readonly PlanEntry[],
  places: readonly PlanPagePlace[],
  /** Photos déjà téléchargées pour la lecture (numéro du fichier). */
  known: ReadonlyMap<number, Uint8Array> = new Map(),
): Promise<PlanImage[]> {
  const images = await Promise.all(
    places.map(async ({ file, page }): Promise<PlanImage | null> => {
      const entry = entries[file - 1];
      if (!entry) return null;
      if (entry.kind === "pdf") {
        const path = entry.pages.find((p) => p.page === page)?.path;
        const bytes = path ? await planJpeg(admin, path) : null;
        return bytes ? { file, page, bytes, mediaType: "image/jpeg" } : null;
      }
      const bytes = known.get(file) ?? (await download(admin, entry.path));
      if (!bytes || bytes.length > MAX_PHOTO_BYTES || !hasMagic(bytes, entry.kind)) return null;
      return {
        file,
        page,
        bytes,
        mediaType: entry.kind === "png" ? "image/png" : "image/jpeg",
      };
    }),
  );
  return images.filter((i) => i !== null);
}

/** Dessins AutoCAD des fichiers demandés, relus dans leur PDF. */
export async function loadDrawings(
  admin: SupabaseClient,
  entries: readonly PlanEntry[],
  files: readonly number[],
): Promise<Map<number, CadSheet>> {
  const out = new Map<number, CadSheet>();
  for (const file of new Set(files)) {
    const entry = entries[file - 1];
    if (entry?.kind !== "pdf") continue;
    const bytes = await download(admin, entry.path);
    const drawing = bytes && bytes.length <= MAX_PLAN_BYTES ? readCadSheet(bytes) : null;
    if (drawing) out.set(file, drawing);
  }
  return out;
}
