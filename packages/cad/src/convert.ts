import {
  CAD_MAX_BLOCKS,
  CAD_MAX_CONTOUR_POINTS,
  CAD_MAX_PLACES,
  CAD_MAX_ROOMS,
  CAD_SHEET_MARK,
  type CadSheet,
  type CadSheetRoom,
  type CadSheetSymbols,
} from "@menao/core";

import { simplifyRing } from "./geometry";
import { writePdf } from "./pdf";
import { readCad } from "./read";
import type { CadSymbol, Pt } from "./types";
import { type CadPage, cadViews } from "./views";

export type CadConversion = {
  /** PDF vectoriel du plan, prêt pour la lecture. */
  pdf: Uint8Array;
  pages: number;
  /** Pièces mesurées dans le dessin. */
  rooms: number;
  /** Fichiers liés absents du dessin. */
  missing: string[];
  sheet: CadSheet;
};

const round = (value: number, step: number) => Math.round(value / step) * step;

/** Contour réduit au nombre de points qu'accepte un tracé, dans le repère d'une image (y vers le bas). */
function sheetContour(contour: readonly Pt[], height: number): string {
  let ring = [...contour];
  for (
    let tolerance = 0.3;
    ring.length > CAD_MAX_CONTOUR_POINTS && tolerance < 40;
    tolerance *= 1.6
  ) {
    ring = simplifyRing(contour, tolerance);
  }
  return ring
    .map((p) => `${Number(p.x.toFixed(2))},${Number((height - p.y).toFixed(2))}`)
    .join(" ");
}

/** Un bloc au nom muet posé plus souvent est un motif (carrelage, arbres), pas un appareil. */
const MAX_UNNAMED = 300;

/**
 * Symboles d'une page, par bloc : numéro du symbole dans le dessin et sa place. Un bloc au nom muet
 * n'est joint que s'il est posé plusieurs fois : la lecture de l'image dira ce qu'il représente.
 */
function sheetSymbols(page: CadPage, ids: ReadonlyMap<CadSymbol, number>): CadSheetSymbols[] {
  const groups = new Map<string, { type: string | null; block: string; at: string[] }>();
  for (const { symbol, at } of page.symbols) {
    const key = `${symbol.kind ?? ""} ${symbol.block}`;
    const group = groups.get(key) ?? { type: symbol.kind, block: symbol.block, at: [] };
    group.at.push(
      `${ids.get(symbol) ?? 0},${Number(at.x.toFixed(1))},${Number((page.height - at.y).toFixed(1))}`,
    );
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter((g) => g.type !== null || (g.at.length >= 2 && g.at.length <= MAX_UNNAMED))
    .sort((a, b) => Number(b.type !== null) - Number(a.type !== null) || b.at.length - a.at.length)
    .slice(0, CAD_MAX_BLOCKS)
    .map((g) => ({ ...g, at: g.at.slice(0, CAD_MAX_PLACES).join(" ") }));
}

function sheetPage(
  page: CadPage,
  number: number,
  ids: ReadonlyMap<CadSymbol, number>,
): CadSheet["pages"][number] {
  return {
    page: number,
    width: Number(page.width.toFixed(2)),
    height: Number(page.height.toFixed(2)),
    mmPerPt: page.mmPerPt,
    title: page.title,
    rooms: page.rooms.slice(0, CAD_MAX_ROOMS).map(({ room, contour }): CadSheetRoom => ({
      name: room.name,
      contour: sheetContour(contour, page.height),
      // Au centième de m² et au centimètre, comme les mesures du relevé.
      areaCm2: round(room.areaMm2 / 100, 100),
      perimeterMm: round(room.perimeterMm, 10),
      writtenCm2: room.writtenM2 === null ? null : Math.round(room.writtenM2 * 10_000),
    })),
    symbols: sheetSymbols(page, ids),
  };
}

/** Texte JSON sans caractère accentué : autant d'octets que de caractères. */
const asciiJson = (value: unknown) =>
  JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

/**
 * Transforme un DWG ou un DXF en PDF vectoriel, une page par vue, et y joint les pièces mesurées
 * dans le dessin. Lève `CadError` si le fichier est illisible, trop ancien ou vide.
 */
export function cadToPdf(bytes: Uint8Array, name: string): CadConversion {
  const drawing = readCad(bytes);
  const { pages, rooms } = cadViews(drawing);
  const ids = new Map(drawing.symbols.map((symbol, i) => [symbol, i + 1]));
  const sheet: CadSheet = {
    v: 1,
    source: drawing.format,
    pages: pages.map((page, i) => sheetPage(page, i + 1, ids)),
    blocks: [...drawing.blocks]
      .map(([block, count]) => ({ name: block, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 80),
    missing: drawing.missing,
  };
  const pdf = writePdf(pages, {
    attachment: { mark: CAD_SHEET_MARK, json: asciiJson(sheet) },
    footer: (page) => [name, page.title, page.scaleLabel].filter(Boolean).join("  ·  "),
  });
  return { pdf, pages: pages.length, rooms: rooms.length, missing: drawing.missing, sheet };
}
