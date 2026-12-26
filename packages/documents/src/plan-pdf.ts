/**
 * Plan métré (F-386, ADR 0555) : le plan de l'architecte, page d'origine reprise telle quelle, avec
 * les pièces mesurées coloriées et numérotées, les symboles comptés et les mesures prises à la
 * main ; à côté, le récapitulatif. A4 couché, une page par vue de `planSheetViews`. Fabriqué dans
 * le navigateur : les plans pèsent trop lourd pour une Edge Function.
 */
import {
  BlendMode,
  clip,
  degrees,
  endPath,
  PDFArray,
  PDFDict,
  PDFDocument,
  type PDFEmbeddedPage,
  type PDFImage,
  PDFName,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  type RGB,
  rgb,
} from "pdf-lib";
import { hexToRgb } from "../../core/src/document-style.ts";
import type { PlanSheetView } from "../../core/src/plan-sheet.ts";
import { winAnsi } from "./format.ts";
import {
  COLOR,
  Canvas,
  type DocumentLogo,
  embedFonts,
  embedLogo,
  fitLogo,
  PAGE,
  wrap,
} from "./pdf-layout.ts";
import { WHITE } from "./pdf-theme.ts";

export const PLAN_SHEET_TEXTS = {
  title: "Plan métré",
  views: {
    surfaces: "Surfaces",
    sols: "Revêtements de sol",
    electricite: "Électricité",
    mesures: "Mesures prises sur le plan",
  },
  groups: {
    principale: "Pièces principales",
    chambre: "Chambres",
    eau: "Pièces d'eau",
    circulation: "Circulations",
    annexe: "Annexes",
    carrelage: "Carrelage",
    parquet: "Parquet",
    sol_souple: "Sol souple",
    parquet_poncer: "Parquet à poncer",
    existant_nettoyer: "Sol existant à nettoyer",
    point_lumineux: "Points lumineux",
    spot: "Spots",
    prise: "Prises",
    prise_specialisee: "Prises spécialisées",
    interrupteur: "Interrupteurs",
    autre: "Autres",
  } as Record<string, string>,
  columns: {
    room: "Pièce",
    area: "Surface",
    perimeter: "Périmètre",
    work: "Ouvrage",
    measure: "Mesure",
  },
  total: "Total",
  outside: "Hors des pièces",
  exact: "Mesures prises dans le dessin AutoCAD.",
  estimated: "* Surface estimée d'après les cotes du plan, à vérifier.",
  source: (name: string, page: number) => `${name}, page ${page}`,
  continued: (title: string) => `${title} (suite)`,
  page: (i: number, n: number) => `Page ${i} / ${n}`,
} as const;
const T = PLAN_SHEET_TEXTS;

/** Couleurs des familles : les mêmes à l'écran pour les symboles (plan-symbols.tsx). */
const GROUP_COLORS: Record<string, string> = {
  principale: "#4869f6",
  chambre: "#8b5cf6",
  eau: "#0891b2",
  circulation: "#e08a00",
  annexe: "#64748b",
  carrelage: "#0891b2",
  parquet: "#b45309",
  sol_souple: "#7c3aed",
  parquet_poncer: "#e08a00",
  existant_nettoyer: "#64748b",
  point_lumineux: "#2563eb",
  spot: "#0f766e",
  prise: "#c026d3",
  prise_specialisee: "#7c3aed",
  interrupteur: "#ea580c",
  autre: "#475569",
};
const MARK_COLORS = { surface: "#4869f6", longueur: "#dc2626", comptage: "#0f766e" } as const;
const rgbOf = (hex: string): RGB => rgb(...hexToRgb(hex));
const groupColor = (group: string): RGB => rgbOf(GROUP_COLORS[group] ?? "#475569");

/** Page du plan d'origine : le PDF déposé, ou son image (photo, page impossible à reprendre). */
export type PlanSheetSource =
  { kind: "pdf"; bytes: Uint8Array; page: number } | { kind: "png" | "jpeg"; bytes: Uint8Array };

export type PlanPdfData = {
  /** Nom de l'appel d'offres et du client. */
  name: string;
  client: string | null;
  company: string;
  views: PlanSheetView[];
  /** Noms des plans déposés, dans l'ordre. */
  files: string[];
};

const WIDTH = PAGE.height;
const HEIGHT = PAGE.width;
const MARGIN = 28;
const HEADER = 44;
const FOOTER = 20;
const BODY_TOP = HEIGHT - MARGIN - HEADER;
const BODY_BOTTOM = MARGIN + FOOTER;
const PANEL_MIN = 214;
const PANEL_MAX = 330;
const GAP = 18;

const decimals = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const whole = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const m2 = (cm2: number | null) => (cm2 === null ? "—" : `${decimals.format(cm2 / 10_000)} m²`);
const metres = (mm: number | null) => (mm === null ? "—" : `${decimals.format(mm / 1000)} m`);

type Backdrop = { page: PDFEmbeddedPage; turn: number } | { image: PDFImage };

/** Calques masqués à l'ouverture : repris hors de leur fichier, ils réapparaîtraient. */
function hidesLayers(source: PDFDocument): boolean {
  const layers = source.catalog.lookupMaybe(PDFName.of("OCProperties"), PDFDict);
  const shown = layers?.lookupMaybe(PDFName.of("D"), PDFDict);
  if (!shown) return false;
  const off = shown.lookupMaybe(PDFName.of("OFF"), PDFArray);
  return (off?.size() ?? 0) > 0 || shown.get(PDFName.of("BaseState")) === PDFName.of("OFF");
}

async function embedSource(doc: PDFDocument, source: PlanSheetSource): Promise<Backdrop | null> {
  try {
    if (source.kind !== "pdf") {
      const image =
        source.kind === "png" ? await doc.embedPng(source.bytes) : await doc.embedJpg(source.bytes);
      await image.embed();
      return { image };
    }
    const plan = await PDFDocument.load(source.bytes, { updateMetadata: false });
    if (hidesLayers(plan)) return null;
    const page = plan.getPage(source.page - 1);
    const box = page.getCropBox();
    const embedded = await doc.embedPage(page, {
      left: box.x,
      bottom: box.y,
      right: box.x + box.width,
      top: box.y + box.height,
    });
    await embedded.embed();
    return { page: embedded, turn: ((page.getRotation().angle % 360) + 360) % 360 };
  } catch {
    return null;
  }
}

type Box = { x: number; y: number; w: number; h: number };

function drawBackdrop(c: Canvas, backdrop: Backdrop, { x, y, w, h }: Box) {
  if ("image" in backdrop) {
    c.page.drawImage(backdrop.image, { x, y, width: w, height: h });
    return;
  }
  // Page tournée dans son fichier : reprise comme elle s'affiche.
  const { page, turn } = backdrop;
  if (turn === 90) {
    c.page.drawPage(page, { x, y: y + h, width: h, height: w, rotate: degrees(-90) });
  } else if (turn === 180) {
    c.page.drawPage(page, { x: x + w, y: y + h, width: w, height: h, rotate: degrees(180) });
  } else if (turn === 270) {
    c.page.drawPage(page, { x: x + w, y, width: h, height: w, rotate: degrees(90) });
  } else {
    c.page.drawPage(page, { x, y, width: w, height: h });
  }
}

/** Texte coupé à la largeur, avec des points de suspension. */
function fit(c: Canvas, text: string, size: number, width: number, bold = false): string {
  const font = bold ? c.fonts.bold : c.fonts.regular;
  const clean = winAnsi(text);
  if (font.widthOfTextAtSize(clean, size) <= width) return clean;
  let cut = clean.length;
  while (cut > 1 && font.widthOfTextAtSize(`${clean.slice(0, cut).trimEnd()}…`, size) > width)
    cut--;
  return `${clean.slice(0, cut).trimEnd()}…`;
}

function centred(c: Canvas, text: string, x: number, y: number, size: number, color: RGB) {
  const width = c.fonts.bold.widthOfTextAtSize(text, size);
  c.text(text, x - width / 2, y - size * 0.36, size, { bold: true, color });
}

function badge(c: Canvas, x: number, y: number, radius: number, label: string, color: RGB) {
  c.page.drawCircle({ x, y, size: radius, color, borderColor: WHITE, borderWidth: 0.8 });
  centred(c, label, x, y, radius * (label.length > 2 ? 0.85 : 1.12), WHITE);
}

/** Repère d'échelle : la plus grande longueur ronde qui tient dans le quart du plan. */
function scaleBar(c: Canvas, box: Box, pointsPerMm: number) {
  const length = [50, 20, 10, 5, 2, 1].find((m) => m * 1000 * pointsPerMm <= box.w / 4);
  if (!length) return;
  const w = length * 1000 * pointsPerMm;
  const y = box.y - 9;
  for (const [i, color] of [COLOR.text, WHITE].entries()) {
    c.page.drawRectangle({
      x: box.x + (w / 2) * i,
      y,
      width: w / 2,
      height: 3,
      color,
      borderColor: COLOR.text,
      borderWidth: 0.5,
    });
  }
  c.text(winAnsi(`${length} m`), box.x + w + 5, y - 0.5, 7, { color: COLOR.muted });
}

type Cell = { text: string; bold?: boolean; color?: RGB };
type Row = {
  marker?: { label: string; color: RGB };
  name: string;
  muted?: boolean;
  strong?: boolean;
  cells: Cell[];
};
type Table = {
  first: string;
  headers: (Cell | { dot: RGB })[];
  widths: number[];
  rows: Row[];
  total: Row | null;
};

const ROW = 15;
/** Ligne supplémentaire d'un nom long, sur deux lignes au plus. */
const NAME_LINE = 10;

/** Lignes du tableau à partir de `from` ; renvoie la première ligne qui n'a pas tenu. */
function drawTable(c: Canvas, table: Table, x: number, width: number, from: number): number {
  const numbered = table.rows.some((r) => r.marker);
  const nameX = x + (numbered ? 20 : 0);
  const cellsWidth = table.widths.reduce((a, b) => a + b, 0);
  const nameWidth = width - (nameX - x) - cellsWidth - 4;
  const right = x + width;
  const head = c.y - 9;
  c.text(winAnsi(table.first), nameX, head, 7.5, { bold: true, color: COLOR.muted });
  let cx = right - cellsWidth;
  table.headers.forEach((h, i) => {
    const w = table.widths[i] ?? 0;
    if ("dot" in h) c.page.drawCircle({ x: cx + w / 2, y: head + 2.5, size: 3.6, color: h.dot });
    else {
      c.text(winAnsi(h.text), cx, head, 7.5, {
        bold: true,
        color: COLOR.muted,
        align: "right",
        width: w,
      });
    }
    cx += w;
  });
  c.y -= 15;
  const line = (y: number) =>
    c.page.drawLine({
      start: { x, y },
      end: { x: right, y },
      thickness: 0.5,
      color: COLOR.line,
    });
  line(c.y);
  const nameOf = (row: Row): string[] => {
    const lines = wrap(
      winAnsi(row.name),
      row.strong ? c.fonts.bold : c.fonts.regular,
      8.5,
      nameWidth,
    );
    return lines.length <= 2
      ? lines
      : [lines[0] ?? "", fit(c, lines.slice(1).join(" "), 8.5, nameWidth, row.strong)];
  };
  const heightOf = (row: Row) => ROW + (nameOf(row).length - 1) * NAME_LINE;
  const draw = (row: Row) => {
    const y = c.y - ROW / 2;
    const names = nameOf(row);
    if (row.marker) badge(c, x + 7, y, 5.6, row.marker.label, row.marker.color);
    names.forEach((name, n) =>
      c.text(name, nameX, y - 3 - n * NAME_LINE, 8.5, {
        bold: row.strong,
        ...(row.muted ? { color: COLOR.muted } : {}),
      }),
    );
    let at = right - cellsWidth;
    row.cells.forEach((cell, i) => {
      const w = table.widths[i] ?? 0;
      const dotted = "dot" in (table.headers[i] ?? {});
      const text = winAnsi(cell.text);
      const font = cell.bold ? c.fonts.bold : c.fonts.regular;
      const left = dotted
        ? at + (w - font.widthOfTextAtSize(text, 8.5)) / 2
        : at + w - font.widthOfTextAtSize(text, 8.5);
      c.text(text, left, y - 3, 8.5, {
        bold: cell.bold,
        ...(cell.color ? { color: cell.color } : {}),
      });
      at += w;
    });
    c.y -= ROW + (names.length - 1) * NAME_LINE;
    line(c.y);
  };
  let i = from;
  // La dernière ligne garde le total avec elle.
  while (i < table.rows.length) {
    const last = i === table.rows.length - 1;
    const row = table.rows[i] as Row;
    if (c.y - heightOf(row) - (last && table.total ? ROW : 0) < c.bottom) return i;
    draw(row);
    i++;
  }
  if (table.total) draw(table.total);
  return i;
}

function tableOf(view: PlanSheetView): Table {
  if (view.kind === "electricite") {
    const totals = view.groups.map((_, g) => view.rows.reduce((n, r) => n + (r.counts[g] ?? 0), 0));
    return {
      first: T.columns.room,
      headers: view.groups.map((g) => ({ dot: groupColor(g) })),
      widths: view.groups.map(() => 24),
      rows: view.rows.map((r) => ({
        name: r.name ?? T.outside,
        muted: r.name === null,
        cells: r.counts.map((n) => ({ text: n ? String(n) : "" })),
      })),
      total: {
        name: T.total,
        strong: true,
        cells: totals.map((n) => ({ text: String(n), bold: true })),
      },
    };
  }
  if (view.kind === "mesures") {
    return {
      first: T.columns.work,
      headers: [{ text: T.columns.measure }],
      widths: [72],
      rows: view.rows.map((r) => ({
        marker: { label: String(r.number), color: rgbOf(MARK_COLORS[r.kind]) },
        name: r.name,
        cells: [
          {
            text:
              r.quantityMilli === null
                ? "—"
                : r.kind === "longueur"
                  ? metres(r.quantityMilli)
                  : whole.format(r.quantityMilli / 1000),
            bold: true,
          },
        ],
      })),
      total: null,
    };
  }
  const total = view.rows.reduce((sum, r) => sum + (r.areaCm2 ?? 0), 0);
  return {
    first: T.columns.room,
    headers: [{ text: T.columns.area }, { text: T.columns.perimeter }],
    widths: [62, 52],
    rows: view.rows.map((r) => ({
      marker: { label: String(r.number), color: groupColor(r.group) },
      name: r.name,
      cells: [
        { text: `${m2(r.areaCm2)}${r.estimated ? " *" : ""}`, bold: true },
        { text: metres(r.perimeterMm), color: COLOR.muted },
      ],
    })),
    total: { name: T.total, strong: true, cells: [{ text: m2(total), bold: true }, { text: "" }] },
  };
}

function legendOf(view: PlanSheetView): { color: RGB; label: string; value: string }[] {
  if (view.kind === "mesures") return [];
  if (view.kind === "electricite") {
    return view.groups.map((g, i) => ({
      color: groupColor(g),
      label: T.groups[g] ?? g,
      value: String(view.rows.reduce((n, r) => n + (r.counts[i] ?? 0), 0)),
    }));
  }
  return view.totals.map((t) => ({
    color: groupColor(t.group),
    label: T.groups[t.group] ?? t.group,
    value: m2(t.areaCm2),
  }));
}

/** Dessin d'une vue ; `box` : la page du plan entière, dont seule la partie cadrée se voit. */
function drawView(c: Canvas, view: PlanSheetView, box: Box) {
  const scale = box.w / view.width;
  const at = (p: { x: number; y: number }) => ({
    x: box.x + p.x * scale,
    y: box.y + box.h - p.y * scale,
  });
  const path = (points: readonly { x: number; y: number }[]) =>
    points.map((p, i) => `${i ? "L" : "M"} ${p.x * scale} ${p.y * scale}`).join(" ");
  const origin = { x: box.x, y: box.y + box.h };
  const radius = 6.8;
  if (view.kind === "electricite") {
    // Taille réelle d'un symbole sur le plan, ou presque : 1 % de la page.
    const size = Math.min(6, Math.max(3, box.w * 0.0085));
    for (const dot of view.dots) {
      const color = groupColor(dot.group);
      const p = at(dot);
      c.page.drawCircle({ ...p, size, color, opacity: 0.25, borderColor: color, borderWidth: 1.1 });
    }
    return;
  }
  if (view.kind === "mesures") {
    for (const mark of view.marks) {
      const color = rgbOf(MARK_COLORS[mark.kind]);
      if (mark.kind === "comptage") {
        for (const p of mark.points) badge(c, at(p).x, at(p).y, 4.6, String(mark.number), color);
        continue;
      }
      c.page.drawSvgPath(path(mark.points), { ...origin, borderColor: color, borderWidth: 2 });
      const [a, b] = mark.points;
      if (a && b) {
        const middle = at({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        badge(c, middle.x, middle.y, radius, String(mark.number), color);
      }
    }
    return;
  }
  // Couleurs « multipliées » : les traits et les cotes du plan restent lisibles dessous.
  view.shapes.forEach((shape, i) => {
    const color = groupColor(shape.group);
    c.page.drawSvgPath(`${path(shape.points)} Z`, {
      ...origin,
      color,
      opacity: 0.24,
      blendMode: BlendMode.Multiply,
    });
    c.page.drawSvgPath(`${path(shape.points)} Z`, {
      ...origin,
      borderColor: color,
      borderWidth: 1.2,
      ...(view.rows[i]?.estimated ? { borderDashArray: [4, 3] } : {}),
    });
  });
  for (const shape of view.shapes) {
    const p = at(shape.at);
    badge(c, p.x, p.y, radius, String(shape.number), groupColor(shape.group));
  }
}

export async function renderPlanPdf(
  data: PlanPdfData,
  assets: {
    logo?: DocumentLogo | null;
    /** Page d'origine d'une vue ; `image` : sa version en image, si le PDF ne se reprend pas. */
    source: (file: number, page: number, image: boolean) => Promise<PlanSheetSource | null>;
  },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${T.title} - ${data.name}`);
  doc.setAuthor(data.company);
  doc.setCreator("MENAO");
  doc.setProducer("MENAO");
  doc.setLanguage("fr-FR");
  const fonts = await embedFonts(doc);
  const logo = await embedLogo(doc, assets.logo);
  const c = new Canvas(doc, fonts);
  doc.removePage(0);
  c.bottom = BODY_BOTTOM;

  const backdrops = new Map<string, Backdrop | null>();
  const backdropOf = async (file: number, page: number) => {
    const key = `${file}:${page}`;
    const known = backdrops.get(key);
    if (known !== undefined) return known;
    const first = await assets.source(file, page, false);
    let found = first ? await embedSource(doc, first) : null;
    if (!found && first?.kind !== "png" && first?.kind !== "jpeg") {
      const image = await assets.source(file, page, true);
      found = image ? await embedSource(doc, image) : null;
    }
    backdrops.set(key, found);
    return found;
  };

  const newPage = (view: PlanSheetView, title: string) => {
    c.page = doc.addPage([WIDTH, HEIGHT]);
    const top = HEIGHT - MARGIN;
    const right = WIDTH - MARGIN;
    let x = MARGIN;
    if (logo) {
      const size = fitLogo(logo.width, logo.height, { width: 96, height: 32 });
      c.page.drawImage(logo, { x, y: top - size.height, ...size });
      x += size.width + 12;
    }
    c.text(fit(c, data.company, 11, 230, true), x, top - 12, 11, { bold: true });
    const project = [data.name, data.client].filter(Boolean).join(" · ");
    c.text(fit(c, project, 8.5, 300), x, top - 25, 8.5, { color: COLOR.muted });
    c.text(winAnsi(title), right - 320, top - 14, 16, {
      bold: true,
      color: COLOR.primary,
      align: "right",
      width: 320,
    });
    const source = T.source(data.files[view.file - 1] ?? "", view.page);
    c.text(fit(c, source, 8.5, 320), right - 320, top - 27, 8.5, {
      color: COLOR.muted,
      align: "right",
      width: 320,
    });
    c.y = BODY_TOP;
  };

  for (const view of data.views) {
    const title = T.views[view.kind];
    newPage(view, title);
    // Le plan prend la place que le tableau lui laisse, à ses proportions.
    const height = BODY_TOP - BODY_BOTTOM - (view.mmPerPx ? 14 : 0);
    const { window: win } = view;
    const ratio = win.width / win.height;
    const widest = WIDTH - MARGIN * 2 - GAP - PANEL_MIN;
    const w = Math.min(widest, height * ratio);
    const h = w / ratio;
    const box: Box = { x: MARGIN, y: BODY_TOP - h, w, h };
    const scale = w / win.width;
    const full: Box = {
      x: box.x - win.x * scale,
      y: BODY_TOP + win.y * scale - view.height * scale,
      w: view.width * scale,
      h: view.height * scale,
    };
    const backdrop = await backdropOf(view.file, view.page);
    c.page.pushOperators(pushGraphicsState(), rectangle(box.x, box.y, w, h), clip(), endPath());
    if (backdrop) drawBackdrop(c, backdrop, full);
    drawView(c, view, full);
    c.page.pushOperators(popGraphicsState());
    c.page.drawRectangle({
      x: box.x,
      y: box.y,
      width: w,
      height: h,
      borderColor: COLOR.line,
      borderWidth: 0.8,
    });
    if (view.mmPerPx) scaleBar(c, box, scale / view.mmPerPx);

    // Récapitulatif : familles, tableau, puis ce que valent les mesures.
    const x = MARGIN + w + GAP;
    const width = Math.min(PANEL_MAX, WIDTH - MARGIN - x);
    c.y = BODY_TOP;
    for (const item of legendOf(view)) {
      c.page.drawRectangle({
        x,
        y: c.y - 11,
        width: 9,
        height: 9,
        color: item.color,
        opacity: 0.35,
        borderColor: item.color,
        borderWidth: 1,
      });
      c.text(winAnsi(item.label), x + 15, c.y - 9.5, 8.5);
      c.text(winAnsi(item.value), x, c.y - 9.5, 8.5, { bold: true, align: "right", width });
      c.y -= 14;
    }
    if (view.kind !== "mesures") c.y -= 8;
    const notes = [
      view.exact && view.kind !== "mesures" ? T.exact : null,
      "rows" in view && view.rows.some((r) => "estimated" in r && r.estimated) ? T.estimated : null,
    ].filter((n): n is NonNullable<typeof n> => n !== null);
    const table = tableOf(view);
    let next = drawTable(c, table, x, width, 0);
    // Suite du tableau, en colonnes sur toute la page.
    const columns = 3;
    const columnWidth = (WIDTH - MARGIN * 2 - GAP * (columns - 1)) / columns;
    let end = { x, y: c.y, width };
    while (next < table.rows.length) {
      newPage(view, T.continued(title));
      for (let col = 0; col < columns && next < table.rows.length; col++) {
        c.y = BODY_TOP;
        const cx = MARGIN + col * (columnWidth + GAP);
        next = drawTable(c, table, cx, columnWidth, next);
        end = { x: cx, y: c.y, width: columnWidth };
      }
    }
    let y = end.y - 4;
    for (const note of notes) {
      for (const text of wrap(winAnsi(note), fonts.regular, 7.5, end.width)) {
        y -= 10;
        if (y > MARGIN + 12) c.text(text, end.x, y, 7.5, { color: COLOR.muted });
      }
    }
  }

  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const label = winAnsi(T.page(i + 1, pages.length));
    page.drawText(label, {
      x: WIDTH - MARGIN - fonts.regular.widthOfTextAtSize(label, 7),
      y: 18,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
    page.drawText(winAnsi(`${data.company} · ${T.title}`), {
      x: MARGIN,
      y: 18,
      size: 7,
      font: fonts.regular,
      color: COLOR.muted,
    });
  });
  return doc.save();
}
