/**
 * Tableau joint à une facture de situation suivie poste par poste (F-416, ADR 0585) : pour chaque
 * poste, le marché, l'avancement, le fait à ce jour, le déjà facturé et cette situation. C'est ce que
 * vérifie l'architecte avant de donner son accord ; chaque colonne tombe juste, au centime.
 */
import type { PDFFont } from "pdf-lib";
import { dateLong, money, quantity, unit, winAnsi } from "./format.ts";
import type { InvoicePdfData } from "./invoice-model.ts";
import { COLOR, CONTENT, PAGE, type Canvas, wrap } from "./pdf-layout.ts";
import { drawTableHeader, type TableColumn, type Theme } from "./pdf-theme.ts";

export const SITUATION_DETAIL_TEXTS = {
  title: (n: number) => `Situation n° ${n}, poste par poste`,
  line: "Poste",
  market: "Marché HT",
  percent: "Fait",
  done: "Cumul HT",
  before: "Précédent HT",
  period: "Cette situation",
  other: "Travaux",
  amendment: (n: number, date: string | null) => `Avenant n° ${n}${date ? ` du ${date}` : ""}`,
  removed: "moins-values",
  total: "Total des travaux HT",
  // TODO(legal) : présentation d'une situation détaillée, à faire valider par l'expert-comptable.
  note: "Montants avant la remise du devis et la reprise des acomptes, déduites en première page.",
};
const T = SITUATION_DETAIL_TEXTS;

type Amounts = { market: number; done: number; before: number };
export type SituationDetailRow = {
  kind: "part" | "line" | "total";
  label: string;
  /** Quantité et prix du marché. */
  detail: string | null;
  market: string;
  percent: string;
  done: string;
  before: string;
  period: string;
};
export type SituationDetail = { title: string; rows: SituationDetailRow[]; note: string | null };

/** Un tiret pour rien : l'œil va droit à ce qui avance. */
const orDash = (cents: number) => (cents === 0 ? "\u2013" : money(cents));
const amounts = (a: Amounts) => ({
  market: money(a.market),
  percent: a.market > 0 ? `${Math.floor((a.done * 100) / a.market)}\u00a0%` : "",
  done: orDash(a.done),
  before: orDash(a.before),
  period: orDash(a.done - a.before),
});
const sum = (rows: readonly Amounts[]): Amounts =>
  rows.reduce(
    (s, r) => ({ market: s.market + r.market, done: s.done + r.done, before: s.before + r.before }),
    { market: 0, done: 0, before: 0 },
  );

/** Contenu du tableau ; null quand la situation est suivie partie par partie. */
export function situationDetail(d: InvoicePdfData): SituationDetail | null {
  const s = d.situation;
  if (d.kind !== "situation" || !s?.lines?.length) return null;
  const rows: SituationDetailRow[] = [];
  const all: Amounts[] = [];
  const sections = [...new Set(s.lines.map((l) => l.section))];
  for (const section of sections) {
    const lines = s.lines.filter((l) => l.section === section);
    const part = lines.map((l) => ({
      market: l.htCents,
      done: l.workHtCents,
      before: l.previousHtCents,
    }));
    all.push(...part);
    rows.push({
      kind: "part",
      label: winAnsi(section ?? T.other),
      detail: null,
      ...amounts(sum(part)),
    });
    lines.forEach((l, i) => {
      const line = part[i];
      if (!line) return;
      rows.push({
        kind: "line",
        label: winAnsi(l.designation),
        detail: `${quantity(l.quantityMilli)} ${l.unitLabel ? winAnsi(l.unitLabel) : unit(l.unit)} × ${money(l.unitPriceHtCents)}`,
        ...amounts(line),
        percent: `${l.percent}\u00a0%`,
      });
    });
  }
  // Avenants signés : une ligne pour ce qu'ils ajoutent, une pour ce qu'ils retirent.
  for (const a of s.amendments ?? []) {
    const label = T.amendment(a.number, a.signedOn ? dateLong(a.signedOn) : null);
    const add = (text: string, line: Amounts) => {
      all.push(line);
      rows.push({ kind: "part", label: winAnsi(text), detail: null, ...amounts(line) });
    };
    if (a.htCents > 0) {
      add(label, {
        market: a.htCents,
        done: a.workHtCents,
        before: a.workHtCents - a.periodHtCents,
      });
    }
    const removed = a.moinsHtCents ?? 0;
    if (removed > 0) {
      add(`${label}, ${T.removed}`, {
        market: -removed,
        done: -removed,
        before: a.moinsPeriodHtCents - removed,
      });
    }
  }
  const total = sum(all);
  rows.push({ kind: "total", label: T.total, detail: null, ...amounts(total) });
  return {
    title: winAnsi(T.title(s.number)),
    rows,
    note: total.done - total.before === d.totals.totalHtCents ? null : winAnsi(T.note),
  };
}

const COLUMNS = [
  { key: "market", label: T.market, width: 66 },
  { key: "percent", label: T.percent, width: 34 },
  { key: "done", label: T.done, width: 66 },
  { key: "before", label: T.before, width: 66 },
  { key: "period", label: T.period, width: 70 },
] as const;
const VALUES = COLUMNS.reduce((w, column) => w + column.width, 0);
const INSET = 6;

/** Dessine le tableau sur une nouvelle page, en-tête répété. */
export function drawSituationDetail(c: Canvas, theme: Theme, detail: SituationDetail) {
  const { regular, bold } = c.fonts;
  const textWidth = CONTENT - VALUES - INSET * 2;
  const x0 = PAGE.margin + INSET + textWidth;
  const heads: TableColumn[] = [{ label: T.line, x: PAGE.margin + INSET }];
  let left = x0;
  for (const column of COLUMNS) {
    heads.push({ label: winAnsi(column.label), x: left, width: column.width, align: "right" });
    left += column.width;
  }
  const header = () => drawTableHeader(c, theme, heads);

  c.addPage();
  c.paragraph(detail.title, 13, { bold: true });
  c.y -= 8;
  header();
  detail.rows.forEach((row, i) => {
    const strong = row.kind !== "line";
    const size = row.kind === "line" ? 8.5 : 9;
    const font: PDFFont = strong ? bold : regular;
    const lines = wrap(row.label, font, size, textWidth - 8);
    const height = lines.length * 10.5 + (row.detail ? 9.5 : 0) + (strong ? 8 : 7);
    // Un titre de partie ne reste jamais seul en bas de page.
    const next = detail.rows[i + 1];
    if (c.ensure(height + (row.kind === "part" && next?.kind === "line" ? 28 : 0))) header();
    if (strong) {
      c.page.drawRectangle({
        x: PAGE.margin,
        y: c.y - height,
        width: CONTENT,
        height,
        color: theme.soft,
      });
    }
    const y = c.y - 11.5;
    lines.forEach((line, n) =>
      c.text(line, PAGE.margin + INSET, y - n * 10.5, size, { bold: strong }),
    );
    if (row.detail) {
      c.text(row.detail, PAGE.margin + INSET, y - lines.length * 10.5 + 0.5, 7, {
        color: COLOR.muted,
      });
    }
    let x = x0;
    for (const column of COLUMNS) {
      c.text(row[column.key], x, y, 8.5, {
        bold: strong || column.key === "period",
        align: "right",
        width: column.width,
      });
      x += column.width;
    }
    c.y -= height;
    if (!strong) c.rule();
  });
  c.y -= 10;
  if (detail.note) c.paragraph(detail.note, 8, { color: COLOR.muted, whole: true });
}
