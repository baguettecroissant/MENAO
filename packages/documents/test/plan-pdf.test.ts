import { writeFileSync } from "node:fs";
import { degrees, PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import type { PlanSheetView } from "../../core/src/plan-sheet.ts";
import { type PlanPdfData, type PlanSheetSource, renderPlanPdf } from "../src/plan-pdf.ts";
import { PNG_LOGO } from "./logo-fixtures.ts";

const keep = (name: string, bytes: Uint8Array) => {
  if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/${name}.pdf`, bytes);
};

/** Plan d'essai de 800 × 500 points (affiché), tourné ou décalé dans son fichier. */
async function planPdf(options: { turn?: number; crop?: boolean; hidden?: boolean } = {}) {
  const doc = await PDFDocument.create();
  const { turn = 0, crop, hidden } = options;
  const side = turn % 180 !== 0;
  const page = doc.addPage(side ? [500, 800] : crop ? [900, 600] : [800, 500]);
  if (crop) page.setCropBox(50, 60, 800, 500);
  page.setRotation(degrees(turn));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const o = crop ? { x: 50, y: 60 } : { x: 0, y: 0 };
  page.drawRectangle({
    x: o.x + 100,
    y: o.y + 100,
    width: 200,
    height: 200,
    borderWidth: 2,
    opacity: 0,
  });
  page.drawText("COIN", { x: o.x + 4, y: o.y + 4, size: 12, font });
  if (hidden) {
    const group = doc.context.register(doc.context.obj({ Type: "OCG", Name: "Cotes" }));
    doc.catalog.set(
      PDFName.of("OCProperties"),
      doc.context.obj({ OCGs: [group], D: { OFF: [group] } }),
    );
  }
  return doc.save();
}

const ring = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const whole = { x: 0, y: 0, width: 1600, height: 1000 };
const base = {
  file: 1,
  page: 1,
  width: 1600,
  height: 1000,
  mmPerPx: 10,
  exact: true,
  window: whole,
};
const surfaces = (count: number): PlanSheetView => ({
  ...base,
  kind: "surfaces",
  shapes: Array.from({ length: count }, (_, i) => ({
    points: ring(40 + (i % 8) * 190, 60 + Math.floor(i / 8) * 110, 180, 100),
    number: i + 1,
    at: { x: 65 + (i % 8) * 190, y: 85 + Math.floor(i / 8) * 110 },
    group: i % 3 ? "principale" : "eau",
  })),
  rows: Array.from({ length: count }, (_, i) => ({
    number: i + 1,
    name: i === 1 ? "Salle de réunion de l'étage, côté jardin et terrasse" : `Pièce ${i + 1}`,
    level: null,
    areaCm2: 123_400 + i * 100,
    perimeterMm: 14_250,
    group: i % 3 ? "principale" : "eau",
    estimated: i === 2,
  })),
  totals: [{ group: "principale", areaCm2: 2_000_000 }],
});
const electrical: PlanSheetView = {
  ...base,
  mmPerPx: null,
  exact: false,
  kind: "electricite",
  dots: [
    { x: 300, y: 300, group: "prise" },
    { x: 340, y: 300, group: "point_lumineux" },
  ],
  groups: ["point_lumineux", "prise"],
  rows: [
    { name: "Séjour", counts: [1, 0] },
    { name: null, counts: [0, 1] },
  ],
};
const measures: PlanSheetView = {
  ...base,
  kind: "mesures",
  marks: [
    { kind: "longueur", number: 1, points: ring(200, 200, 400, 200).slice(0, 3) },
    { kind: "comptage", number: 2, points: [{ x: 900, y: 500 }] },
  ],
  rows: [
    { number: 1, name: "Plinthes", kind: "longueur", quantityMilli: 12_400 },
    { number: 2, name: "Spots", kind: "comptage", quantityMilli: 8000 },
  ],
};
const data = (views: PlanSheetView[]): PlanPdfData => ({
  name: "Villa des Pins – lot sols",
  client: "Atelier d'essai",
  company: "Carrelages d'Essai",
  views,
  files: ["plan rez-de-chaussée.pdf"],
});

describe("renderPlanPdf", () => {
  it("fait une page couchée par vue et reprend chaque plan une seule fois", async () => {
    const bytes = await planPdf();
    const asked: string[] = [];
    const out = await renderPlanPdf(
      data([
        { ...surfaces(9), window: { x: 0, y: 30, width: 1000, height: 855 } },
        electrical,
        measures,
      ]),
      {
        logo: PNG_LOGO,
        source: (file, page, image) => {
          asked.push(`${file}:${page}:${image}`);
          return Promise.resolve({ kind: "pdf", bytes, page: 1 });
        },
      },
    );
    keep("trois-vues", out);
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(0).getWidth()).toBeGreaterThan(doc.getPage(0).getHeight());
    expect(asked).toEqual(["1:1:false"]);
  });

  it("continue un long tableau sur la page suivante", async () => {
    const out = await renderPlanPdf(data([surfaces(72)]), {
      source: () => Promise.resolve(null),
    });
    keep("long", out);
    expect((await PDFDocument.load(out)).getPageCount()).toBe(2);
  });

  it.each([90, 180, 270])("reprend une page tournée de %i degrés", async (turn) => {
    const bytes = await planPdf({ turn });
    const out = await renderPlanPdf(data([electrical]), {
      source: () => Promise.resolve({ kind: "pdf", bytes, page: 1 }),
    });
    keep(`tour-${turn}`, out);
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });

  it("prend l'image de la page quand un calque est masqué ou le PDF illisible", async () => {
    const hidden = await planPdf({ hidden: true });
    for (const bytes of [hidden, new Uint8Array([1, 2, 3])]) {
      const asked: boolean[] = [];
      await renderPlanPdf(data([electrical]), {
        source: (_file, _page, image): Promise<PlanSheetSource> => {
          asked.push(image);
          return Promise.resolve(
            image ? { kind: "png", bytes: PNG_LOGO.bytes } : { kind: "pdf", bytes, page: 1 },
          );
        },
      });
      expect(asked).toEqual([false, true]);
    }
  });

  it("respecte la zone affichée d'une page rognée", async () => {
    const bytes = await planPdf({ crop: true });
    const out = await renderPlanPdf(data([measures]), {
      source: () => Promise.resolve({ kind: "pdf", bytes, page: 1 }),
    });
    keep("rogne", out);
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });
});
