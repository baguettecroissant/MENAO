import { MAX_KEPT_TRACES } from "../src/plan-additions";
import { describe, expect, it } from "vitest";

import {
  CAD_MAX_CONTOUR_POINTS,
  CAD_MAX_ROOMS,
  CAD_MAX_TRACES,
  CAD_SHEET_MARK,
  type CadSheet,
  cadSheetNote,
  cadSymbols,
  cadTraces,
  completeFromDrawing,
  drawingGaps,
  measuredInDrawing,
  keptTraces,
  MAX_CONTOUR_POINTS,
  MAX_TRACED_ROOMS,
  pairTraces,
  parseCadSheet,
  type PlanTrace,
  readCadSheet,
  traceControl,
} from "../src/index";

const room = (name: string, areaCm2: number, contour = "10,10 110,10 110,60 10,60") => ({
  name,
  contour,
  areaCm2,
  perimeterMm: 15_000,
  writtenCm2: null as number | null,
});
const sheet = (rooms = [room("WC", 14_700), room("Séjour", 294_000)]): CadSheet => ({
  v: 1,
  source: "dwg",
  pages: [
    {
      page: 1,
      width: 400,
      height: 300,
      mmPerPt: 17.64,
      title: "RDC",
      rooms,
      symbols: [
        { type: "prise", block: "PC_16A", at: "1,20,30 2,100,50.5" },
        { type: null, block: "E-14", at: "3,40,40 4,60,40" },
      ],
    },
  ],
  blocks: [{ name: "PC_16A", count: 12 }],
  missing: [],
});
const pdfWith = (json: string, length = new TextEncoder().encode(json).length) =>
  new TextEncoder().encode(
    `%PDF-1.7\n4 0 obj\n<< /Type /EmbeddedFile ${CAD_SHEET_MARK} /Length ${length} >>\nstream\n${json}\nendstream\nendobj\n`,
  );
const trace = (rooms: PlanTrace["rooms"], over: Partial<PlanTrace> = {}): PlanTrace => ({
  file: 1,
  page: 1,
  width: 1000,
  height: 800,
  umPerPx: 7000,
  spreadBp: 0,
  anchors: [],
  rooms,
  origin: "dwg",
  ...over,
});
const traced = (name: string, areaCm2: number, perimeterMm = 10_000) => ({
  name,
  areaCm2,
  perimeterMm,
  contour: "0,0 10,0 10,10",
});

describe("fiche d'un plan AutoCAD", () => {
  it("a les mêmes limites que les tracés du relevé", () => {
    expect([CAD_MAX_CONTOUR_POINTS, CAD_MAX_ROOMS, CAD_MAX_TRACES]).toEqual([
      MAX_CONTOUR_POINTS,
      MAX_TRACED_ROOMS,
      MAX_KEPT_TRACES,
    ]);
  });

  it("se lit dans le PDF, et seulement dans un PDF qui en porte une", () => {
    expect(readCadSheet(pdfWith(JSON.stringify(sheet())))).toEqual(sheet());
    expect(readCadSheet(pdfWith("{pas du json"))).toBeNull();
    expect(readCadSheet(pdfWith(JSON.stringify(sheet()), 900_000))).toBeNull();
    expect(readCadSheet(new TextEncoder().encode("%PDF-1.4 un devis"))).toBeNull();
    // Repère loin du début : ce n'est pas une fiche écrite par MENAO.
    const far = new TextEncoder().encode(`%PDF-1.7\n${" ".repeat(9000)}${CAD_SHEET_MARK}`);
    expect(readCadSheet(far)).toBeNull();
  });

  it("écarte ce qui sort des bornes", () => {
    expect(parseCadSheet(null)).toBeNull();
    expect(parseCadSheet({ ...sheet(), v: 2 })).toBeNull();
    expect(parseCadSheet({ ...sheet(), pages: [] })).toBeNull();
    const parsed = parseCadSheet(
      sheet([
        room("Séjour", 294_000),
        room("Hors page", 294_000, "10,10 900,10 900,60"),
        room("Trop grande", 90_000_000),
        room("Contour faux", 294_000, "10,10 a,b 5,5"),
        room("<b>Bureau</b>\nligne", 120_000),
      ]),
    );
    expect(parsed?.pages[0]?.rooms.map((r) => r.name)).toEqual(["Séjour", "b Bureau /b ligne"]);
  });

  it("devient un tracé exact dans les pixels de l'image", () => {
    const [t] = cadTraces(sheet(), 3, [{ file: 3, page: 1, width: 1600, height: 1200 }]);
    expect(t).toMatchObject({ file: 3, page: 1, umPerPx: 4410, origin: "dwg", spreadBp: 0 });
    expect(t?.rooms[0]).toEqual({
      name: "WC",
      contour: "40,40 440,40 440,240 40,240",
      areaCm2: 14_700,
      perimeterMm: 15_000,
    });
    // Image absente, ou qui n'a pas les proportions de la page : pas de tracé.
    expect(cadTraces(sheet(), 3, [{ file: 2, page: 1, width: 1600, height: 1200 }])).toEqual([]);
    expect(cadTraces(sheet(), 3, [{ file: 3, page: 1, width: 1600, height: 900 }])).toEqual([]);
  });

  it("place les blocs du dessin dans les pixels de l'image", () => {
    const size = { file: 3, page: 1, width: 1600, height: 1200 };
    expect(cadSymbols(sheet(), 3, [size])).toEqual([
      {
        file: 3,
        page: 1,
        blocks: [
          {
            type: "prise",
            block: "PC_16A",
            at: [
              { id: 1, x: 80, y: 120 },
              { id: 2, x: 400, y: 202 },
            ],
          },
          {
            type: null,
            block: "E-14",
            at: [
              { id: 3, x: 160, y: 160 },
              { id: 4, x: 240, y: 160 },
            ],
          },
        ],
      },
    ]);
    expect(cadSymbols(sheet(), 3, [{ ...size, height: 900 }])).toEqual([]);
    const page = sheet().pages[0];
    const symbols = [
      { type: "<script>", block: "A", at: "1,20,30 2,900,30 x,1,1" },
      { type: "prise", block: "B", at: "rien" },
    ];
    expect(parseCadSheet({ ...sheet(), pages: [{ ...page, symbols }] })?.pages[0]?.symbols).toEqual(
      [{ type: null, block: "A", at: "1,20,30" }],
    );
    // Fiche écrite avant le comptage des blocs.
    expect(
      parseCadSheet({ ...sheet(), pages: [{ ...page, symbols: undefined }] })?.pages[0]?.symbols,
    ).toEqual([]);
  });

  it("garde les tracés qui portent le plus de pièces, dans l'ordre des pages", () => {
    const pages = [0, 3, 1, 5, 2, 1, 1, 1, 1, 1, 1, 1, 1].map((n, i) =>
      trace(
        Array.from({ length: n }, (_, k) => traced(`P${k}`, 1000)),
        { page: i + 1 },
      ),
    );
    expect(keptTraces(pages).map((t) => t.page)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(keptTraces(pages.slice(0, 2)).map((t) => t.page)).toEqual([1, 2]);
  });

  it("se décrit à la lecture", () => {
    const note = cadSheetNote(sheet(), 2);
    expect(note).toContain("Fichier 2 : PDF tiré d'un dessin AutoCAD (DWG)");
    expect(note).toContain("Séjour (mesuré 29,40 m², sans surface écrite)");
    expect(note).toContain("PC_16A × 12");
  });
});

describe("relevé complété par le dessin", () => {
  const base = { file: 1, page: 1, perimeterMm: null as number | null, uncertain: true };
  const wcs = [trace([traced("WC", 14_700, 5000), traced("WC", 21_000, 6000)])];

  it("donne à deux pièces du même nom deux tracés différents", () => {
    const rooms = [
      { name: "WC", file: 1, page: 1, areaCm2: null },
      { name: "wc", file: 1, page: 1, areaCm2: 14_500 },
      { name: "WC", file: 1, page: 1, areaCm2: null },
    ];
    expect(pairTraces(rooms, wcs).map((t) => t?.areaCm2 ?? null)).toEqual([21_000, 14_700, null]);
  });

  it("remplit une surface absente et n'en remplace jamais une écrite", () => {
    const rooms = [
      { ...base, name: "WC", areaCm2: null, source: "plan" },
      { ...base, name: "Séjour", areaCm2: 290_000, source: "plan" },
      { ...base, name: "Cuisine", areaCm2: 200_000, source: "plan" },
      { ...base, name: "Cave", areaCm2: null, source: "plan" },
    ];
    const traces = [
      trace([traced("WC", 14_700), traced("Séjour", 294_000, 21_800), traced("Cuisine", 136_500)]),
    ];
    expect(completeFromDrawing(rooms, traces)).toEqual([
      { ...rooms[0], areaCm2: 14_700, perimeterMm: 10_000, source: "cotes", uncertain: false },
      // À 1,4 % : les deux concordent, le périmètre vient du dessin.
      { ...rooms[1], perimeterMm: 21_800, uncertain: false },
      // La surface écrite et le dessin se contredisent : elle reste, à l'artisan de trancher.
      { ...rooms[2], perimeterMm: 10_000 },
      rooms[3],
    ]);
    expect(drawingGaps(rooms, traces)).toEqual([null, null, 136_500, null]);
    // Valeur saisie par l'artisan : il a tranché.
    const typed = rooms.map((r) => ({ ...r, source: "saisi" }));
    expect(drawingGaps(typed, traces)).toEqual([null, null, null, null]);
    // Un tracé fait par l'IA n'a pas cette précision : il ne complète rien ici.
    const byAi = traces.map(({ origin: _, ...t }) => t);
    expect(completeFromDrawing(rooms, byAi)).toEqual(rooms);
    expect(drawingGaps(rooms, byAi)).toEqual([null, null, null, null]);
    // Seule la pièce remplie par le dessin est dite « mesurée sur le dessin ».
    const filled = completeFromDrawing(rooms, traces);
    expect(filled.map((r) => measuredInDrawing(r, traces))).toEqual(
      rooms.map((r, i) => r.areaCm2 === null && filled[i]?.areaCm2 !== null),
    );
    expect(filled.some((r) => measuredInDrawing(r, byAi))).toBe(false);
  });

  it("ne contrôle pas une mesure du dessin par elle-même", () => {
    const traces = [trace([traced("WC", 14_700), traced("Séjour", 294_000)])];
    const rooms = [
      { name: "WC", file: 1, page: 1, areaCm2: 14_700, source: "cotes" },
      { name: "Séjour", file: 1, page: 1, areaCm2: 280_000, source: "plan" },
    ];
    expect(traceControl(rooms, traces)).toEqual([
      { name: "Séjour", areaCm2: 280_000, tracedCm2: 294_000, gapBp: 500 },
    ]);
  });
});
