// Lecture et réécriture du classeur Excel d'un DPGF (Edge Function tender-sheet, ADR 0287).
import ExcelJS from "exceljs";
import {
  type DpgfCell,
  type DpgfColumns,
  type DpgfSheet,
  mergeDpgfSheets,
  parseDpgfGrid,
  splitSheetRow,
} from "../../../packages/core/src/dpgf.ts";
import { tenderOptions } from "../../../packages/core/src/dpgf-options.ts";
import { lineTotalHtCents, quoteTotals } from "../../../packages/core/src/quote.ts";
import { vatRate } from "../../../packages/documents/src/format.ts";
import { TENDER_TEXTS } from "../../../packages/documents/src/tender-data.ts";

const MAX_ROWS = 3000;
const MAX_COLUMNS = 30;

export type Sheet = {
  name: string;
  headerRow: number;
  columns: DpgfColumns;
  /** Toutes les feuilles reprises, quand le DPGF en a plusieurs (F-384, ADR 0553). */
  sheets?: { name: string; headerRow: number; columns: DpgfColumns }[];
};

/** Valeur lisible d'une cellule exceljs : formule → résultat, texte enrichi → texte, date → ISO. */
export function cellValue(value: ExcelJS.CellValue): DpgfCell {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("result" in value) return cellValue(value.result as ExcelJS.CellValue);
    if ("richText" in value) {
      return value.richText.map((part) => part.text).join("");
    }
    if ("text" in value && typeof value.text === "string") return value.text;
  }
  return null;
}

export function grid(sheet: ExcelJS.Worksheet): DpgfCell[][] {
  const rows: DpgfCell[][] = [];
  const last = Math.min(sheet.rowCount, MAX_ROWS);
  const width = Math.min(sheet.columnCount, MAX_COLUMNS);
  for (let r = 1; r <= last; r++) {
    const row = sheet.getRow(r);
    const cells: DpgfCell[] = [];
    for (let c = 1; c <= width; c++) {
      cells.push(cellValue(row.getCell(c).value));
    }
    rows.push(cells);
  }
  return rows;
}

/** DPGF du classeur : toutes les feuilles visibles qui ont des postes (F-384, ADR 0553). */
export function readDpgfSheets(workbook: ExcelJS.Workbook) {
  const sheets: DpgfSheet[] = [];
  for (const sheet of workbook.worksheets) {
    if (sheet.state !== "visible") continue;
    const parsed = parseDpgfGrid(grid(sheet));
    if (parsed) sheets.push({ name: sheet.name, parsed });
  }
  return mergeDpgfSheets(sheets);
}

export async function readWorkbook(bytes: ArrayBuffer): Promise<ExcelJS.Workbook | null> {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    return workbook;
  } catch {
    return null;
  }
}

export type TenderSheetLine = {
  code: string | null;
  designation: string;
  unit_label: string | null;
  architect_quantity_milli: number | null;
  quantity_milli: number | null;
  unit_price_ht_cents: number | null;
  sheet_row: number | null;
  /** Choix de l'entreprise (F-414) ; absent avant sa migration. */
  option?: boolean | null;
};

/**
 * Quantités (quand l'entreprise les a changées) et prix unitaires dans les cellules du DPGF ; total
 * de la ligne écrit seulement si l'architecte n'y a pas mis de formule. Feuille « Écarts MENAO »
 * quand des quantités ont changé, « Postes ajoutés MENAO » quand l'entreprise en a ajouté (F-388) :
 * le cadre de l'architecte reste tel quel ; formules recalculées à l'ouverture. Chaque ligne
 * retourne dans sa feuille d'origine. Null quand une feuille du DPGF manque dans le classeur.
 */
export function applyTenderPrices(
  workbook: ExcelJS.Workbook,
  refs: readonly { name: string; columns: DpgfColumns }[],
  rows: readonly TenderSheetLine[],
): number | null {
  const targets: { sheet: ExcelJS.Worksheet; columns: DpgfColumns }[] = [];
  for (const { name, columns } of refs) {
    const sheet = workbook.getWorksheet(name);
    if (!sheet) return null;
    targets.push({ sheet, columns });
  }
  const gaps: (string | number | null)[][] = [];
  for (const line of rows) {
    if (!line.sheet_row) continue;
    const at = splitSheetRow(line.sheet_row);
    const target = targets[at.sheet];
    if (!target) continue;
    const { sheet, columns } = target;
    const row = sheet.getRow(at.row);
    const quantity = line.quantity_milli;
    if (quantity !== null && quantity !== line.architect_quantity_milli) {
      if (columns.quantity !== null && columns.quantity !== undefined) {
        row.getCell(columns.quantity + 1).value = quantity / 1000;
      }
      gaps.push([
        line.code,
        line.designation,
        line.unit_label,
        line.architect_quantity_milli === null ? null : line.architect_quantity_milli / 1000,
        quantity / 1000,
      ]);
    }
    const price = line.unit_price_ht_cents;
    if (price === null) continue;
    if (columns.unitPrice !== null && columns.unitPrice !== undefined) {
      row.getCell(columns.unitPrice + 1).value = price / 100;
    }
    if (columns.total !== null && columns.total !== undefined && quantity !== null) {
      const cell = row.getCell(columns.total + 1);
      // Une formule de l'architecte (quantité × prix) reste en place et se recalcule.
      if (!cell.formula) {
        cell.value = Math.round((quantity * price) / 1000) / 100;
      }
    }
    row.commit();
  }
  addedSheet(
    workbook,
    rows.filter((line) => !line.sheet_row),
  );
  if (gaps.length > 0) {
    const note = workbook.addWorksheet(freeName(workbook, "Écarts MENAO"));
    note.addRow(["Quantités modifiées par l'entreprise par rapport au DPGF"]);
    note.addRow([]);
    note.addRow(["N°", "Désignation", "Unité", "Quantité du DPGF", "Quantité de l'entreprise"]);
    for (const gap of gaps) note.addRow(gap);
    note.getRow(1).font = { bold: true };
    note.getRow(3).font = { bold: true };
    note.getColumn(2).width = 60;
  }
  workbook.calcProperties.fullCalcOnLoad = true;
  return gaps.length;
}

/** Nom de feuille libre : un classeur déjà passé par MENAO garde ses feuilles. */
function freeName(workbook: ExcelJS.Workbook, name: string): string {
  let free = name;
  for (let n = 2; workbook.getWorksheet(free); n++) free = `${name} (${n})`;
  return free;
}

/** Postes que l'entreprise a ajoutés : hors du cadre de l'architecte, avec leur total. */
function addedSheet(workbook: ExcelJS.Workbook, lines: readonly TenderSheetLine[]): void {
  if (lines.length === 0) return;
  const c = SHEET_TEXTS.columns;
  const sheet = workbook.addWorksheet(freeName(workbook, SHEET_TEXTS.added.name));
  sheet.addRow([SHEET_TEXTS.added.title]).font = { bold: true };
  sheet.addRow([SHEET_TEXTS.added.note]).font = { italic: true };
  sheet.addRow([]);
  sheet.addRow([c.code, c.designation, c.unit, c.planQuantity, c.unitPrice, c.total]).font = {
    bold: true,
  };
  const money = '#,##0.00 "€"';
  const first = sheet.rowCount + 1;
  let totalCents = 0;
  for (const line of lines) {
    const { quantity_milli: quantity, unit_price_ht_cents: price } = line;
    const row = sheet.addRow([
      line.code,
      line.designation,
      line.unit_label,
      quantity === null ? null : quantity / 1000,
      price === null ? null : price / 100,
    ]);
    const cents = quantity !== null && price !== null ? lineTotalHtCents(quantity, price) : null;
    totalCents += cents ?? 0;
    row.getCell(6).value = {
      formula: `IF(AND(ISNUMBER(D${row.number}),ISNUMBER(E${row.number})),ROUND(D${row.number}*E${row.number},2),"")`,
      result: cents === null ? "" : cents / 100,
    };
    row.getCell(5).numFmt = money;
    row.getCell(6).numFmt = money;
  }
  const last = sheet.rowCount;
  const total = sheet.addRow([null, null, null, null, TENDER_TEXTS.totalHt]);
  total.getCell(6).value = { formula: `SUM(F${first}:F${last})`, result: totalCents / 100 };
  total.getCell(6).numFmt = money;
  total.font = { bold: true };
  sheet.getColumn(1).width = 10;
  sheet.getColumn(2).width = 60;
  for (let col = 3; col <= 6; col++) sheet.getColumn(col).width = 16;
}

/** Entreprise et TVA du classeur MENAO (F-269, point 128). */
export type TenderWorkbookInfo = {
  /** Nom de l'entreprise qui répond (raison sociale, sinon nom commercial). */
  company: string | null;
  vatRateBp: number;
  /** Entreprise non assujettie : pas de ligne de TVA, mention de l'article 293 B. */
  vatExempt: boolean;
  /** DPGF créé depuis les plans : pas de DPGF de l'architecte, donc pas de « quantité du DPGF ». */
  fromPlans: boolean;
};

const SHEET_TEXTS = {
  company: (name: string) => `Entreprise : ${name}`,
  fromPlans:
    "DPGF établi par l'entreprise à partir des plans : les quantités sont celles qu'elle a relevées et vérifiées (pas de DPGF de l'architecte).",
  architectNote:
    "« Quantité du DPGF » : celle du DPGF de l'architecte ; « Quantité de l'entreprise » : celle retenue pour le prix.",
  columns: {
    code: "N°",
    designation: "Désignation",
    unit: "Unité",
    architectQuantity: "Quantité du DPGF",
    quantity: "Quantité de l'entreprise",
    planQuantity: "Quantité",
    unitPrice: "Prix unitaire HT",
    total: "Total HT",
    option: "Option",
  },
  option: "Option",
  options: "Options HT, hors du total",
  added: {
    name: "Postes ajoutés MENAO",
    title: "Postes ajoutés par l'entreprise",
    note: "Ces postes ne sont pas dans le DPGF de l'architecte : leur total s'ajoute au sien.",
  },
} as const;

/**
 * Classeur MENAO d'un DPGF venu d'un PDF (ADR 0288) ou créé depuis les plans (ADR 0292) : nom de
 * l'entreprise, postes (quantité, prix unitaire, total par formule), puis total HT, TVA et TTC
 * calculés aux règles des devis (packages/core, comme le site et le PDF), écrits en formules avec
 * leur valeur ; options et variantes (F-414) restent hors du total, repérées dans leur colonne.
 * Depuis les plans, la colonne « Quantité du DPGF » n'a pas lieu d'être : une note le
 * dit à la place.
 */
export function buildTenderWorkbook(
  name: string,
  rows: readonly (TenderSheetLine & { kind: "titre" | "poste"; lot?: string | null })[],
  info: TenderWorkbookInfo,
): ExcelJS.Workbook {
  const c = SHEET_TEXTS.columns;
  const rate = info.vatExempt ? 0 : info.vatRateBp;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "MENAO";
  const sheet = workbook.addWorksheet("DPGF");
  sheet.addRow([`DPGF — ${name}`]).font = { bold: true, size: 14 };
  if (info.company) sheet.addRow([SHEET_TEXTS.company(info.company)]).font = { bold: true };
  sheet.addRow([info.fromPlans ? SHEET_TEXTS.fromPlans : SHEET_TEXTS.architectNote]).font = {
    italic: true,
  };
  sheet.addRow([]);
  const headers = info.fromPlans
    ? [c.code, c.designation, c.unit, c.planQuantity, c.unitPrice, c.total]
    : [c.code, c.designation, c.unit, c.architectQuantity, c.quantity, c.unitPrice, c.total];
  // Options et variantes : marquées dans la dernière colonne, hors du total.
  const options = tenderOptions(rows);
  const hasOptions = rows.some((line, i) => line.kind === "poste" && options[i]);
  sheet.addRow(hasOptions ? [...headers, c.option] : headers).font = { bold: true };
  // Colonnes de la quantité retenue, du prix unitaire et du total (lettres et numéros).
  const [qCol, pCol, tCol, oCol] = info.fromPlans ? ["D", "E", "F", "G"] : ["E", "F", "G", "H"];
  const totalIndex = headers.length;
  const money = '#,##0.00 "€"';
  const first = sheet.rowCount + 1;
  const priced: Parameters<typeof quoteTotals>[0][number][] = [];
  let optionsHtCents = 0;
  for (const [at, line] of rows.entries()) {
    if (line.kind === "titre") {
      sheet.addRow([line.code, line.designation]).font = { bold: true };
      continue;
    }
    const qty = line.quantity_milli;
    const price = line.unit_price_ht_cents;
    const row = sheet.addRow([
      line.code,
      line.designation,
      line.unit_label,
      ...(info.fromPlans
        ? []
        : [line.architect_quantity_milli === null ? null : line.architect_quantity_milli / 1000]),
      qty === null ? null : qty / 1000,
      price === null ? null : price / 100,
    ]);
    const r = row.number;
    const lineTotal = qty !== null && price !== null ? lineTotalHtCents(qty, price) : null;
    const isOption = options[at] ?? false;
    if (qty !== null && price !== null) {
      priced.push({ quantityMilli: qty, unitPriceHtCents: price, vatRateBp: rate, isOption });
      if (isOption) optionsHtCents += lineTotal ?? 0;
    }
    if (isOption) row.getCell(totalIndex + 1).value = SHEET_TEXTS.option;
    row.getCell(totalIndex).value = {
      formula: `IF(AND(ISNUMBER(${qCol}${r}),ISNUMBER(${pCol}${r})),ROUND(${qCol}${r}*${pCol}${r},2),"")`,
      result: lineTotal === null ? "" : lineTotal / 100,
    };
    row.getCell(totalIndex - 1).numFmt = money;
    row.getCell(totalIndex).numFmt = money;
  }
  const last = sheet.rowCount;
  const totals = quoteTotals(priced);
  const amounts = `${tCol}${first}:${tCol}${last}`;
  const optionsSum = `SUMIF(${oCol}${first}:${oCol}${last},"${SHEET_TEXTS.option}",${amounts})`;
  const label = (text: string) => [...Array(totalIndex - 2).fill(null), text];
  sheet.addRow([]);
  const ht = sheet.addRow(label(TENDER_TEXTS.totalHt));
  ht.getCell(totalIndex).value = {
    formula: hasOptions ? `SUM(${amounts})-${optionsSum}` : `SUM(${amounts})`,
    result: totals.totalHtCents / 100,
  };
  const totalRows = [ht];
  let ttcFormula = `${tCol}${ht.number}`;
  if (!info.vatExempt) {
    const vat = sheet.addRow(label(TENDER_TEXTS.vat(vatRate(rate).replace(/ /g, " "))));
    vat.getCell(totalIndex).value = {
      formula: `ROUND(${tCol}${ht.number}*${rate / 10_000},2)`,
      result: totals.totalTvaCents / 100,
    };
    totalRows.push(vat);
    ttcFormula = `${tCol}${ht.number}+${tCol}${vat.number}`;
  }
  const ttc = sheet.addRow(label(TENDER_TEXTS.totalTtc));
  ttc.getCell(totalIndex).value = { formula: ttcFormula, result: totals.totalTtcCents / 100 };
  totalRows.push(ttc);
  if (hasOptions) {
    const extra = sheet.addRow(label(SHEET_TEXTS.options));
    extra.getCell(totalIndex).value = { formula: optionsSum, result: optionsHtCents / 100 };
    totalRows.push(extra);
  }
  for (const row of totalRows) {
    row.font = { bold: true };
    row.getCell(totalIndex).numFmt = money;
  }
  if (info.vatExempt) sheet.addRow([TENDER_TEXTS.vatExempt]).font = { italic: true };
  sheet.getColumn(1).width = 10;
  sheet.getColumn(2).width = 60;
  for (let col = 3; col <= totalIndex; col++) sheet.getColumn(col).width = 16;
  workbook.calcProperties.fullCalcOnLoad = true;
  return workbook;
}
