// Un tableur lu comme une grille (F-148, F-519) : partagé par library-import et data-import.
import ExcelJS from "exceljs";
import {
  type ImportCell,
  MAX_IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  parseCsv,
} from "../../../packages/core/src/library-import.ts";
import { cellValue } from "../tender-sheet/sheet.ts";

/** Grille du fichier : feuille visible la plus remplie d'un classeur, ou CSV (UTF-8, sinon Windows-1252). */
export async function readGrid(
  bytes: ArrayBuffer,
  csv: boolean,
): Promise<{ sheet: string | null; grid: ImportCell[][] } | null> {
  if (csv) {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
    return { sheet: null, grid: parseCsv(text).slice(0, MAX_IMPORT_ROWS + 10) };
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes);
  } catch {
    return null;
  }
  let best: { sheet: string; grid: ImportCell[][]; filled: number } | null = null;
  for (const sheet of workbook.worksheets) {
    if (sheet.state !== "visible") continue;
    const rows: ImportCell[][] = [];
    const last = Math.min(sheet.rowCount, MAX_IMPORT_ROWS + 10);
    const width = Math.min(sheet.columnCount, MAX_IMPORT_COLUMNS);
    let filled = 0;
    for (let r = 1; r <= last; r++) {
      const row = sheet.getRow(r);
      const cells: ImportCell[] = [];
      for (let c = 1; c <= width; c++) cells.push(cellValue(row.getCell(c).value));
      if (cells.some((c) => c !== null && c !== "")) filled++;
      rows.push(cells);
    }
    if (!best || filled > best.filled) best = { sheet: sheet.name, grid: rows, filled };
  }
  return best ? { sheet: best.sheet, grid: best.grid } : null;
}
