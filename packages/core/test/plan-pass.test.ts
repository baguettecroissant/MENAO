import { describe, expect, it } from "vitest";
import {
  countsFromPages,
  finishesToAdd,
  type PlanPageLabel,
  type SymbolPageEntry,
  type SymbolPageRead,
  symbolsAfterPass,
} from "../src/plan-pass";
import type { DrawnBlocks, FoundSymbol, PlanSymbol, SymbolKind } from "../src/plan-symbols";

const row = (type: SymbolKind, n: number, y = 100, dx = 0): FoundSymbol[] =>
  Array.from({ length: n }, (_, i) => ({ type, x: 100 + i * 150 + dx, y, room: null }));
const page = (n: number, found: FoundSymbol[], over = {}): SymbolPageRead => ({
  file: 1,
  page: n,
  width: 2000,
  height: 1400,
  found,
  zoneFound: null,
  legend: ["croix = point lumineux"],
  ...over,
});
const label = (n: number, text: string, over: Partial<PlanPageLabel> = {}): PlanPageLabel => ({
  file: 1,
  page: n,
  label: text,
  role: "projet",
  ...over,
});
const counted = (n: number, count: number, file = 1) => ({
  symbols: row("prise", count).map((s): PlanSymbol => ({ ...s, file, page: n, doubt: false })),
  pages: [{ file, page: n, width: 2000, height: 1400, lines: [] }] as SymbolPageEntry[],
});
const pass = (over: Partial<Parameters<typeof symbolsAfterPass>[0]>) =>
  symbolsAfterPass({
    current: { symbols: [], pages: [] },
    read: [],
    blocks: [],
    labels: [],
    traces: [],
    ...over,
  });
const perPage = (symbols: readonly PlanSymbol[]) =>
  symbols.reduce<Record<string, number>>((out, s) => {
    const at = `${s.file}:${s.page}`;
    return { ...out, [at]: (out[at] ?? 0) + 1 };
  }, {});

describe("symbolsAfterPass", () => {
  it("premier passage : les plans d'électricité comptent, les autres non", () => {
    const result = pass({
      read: [page(1, row("prise", 6)), page(2, row("prise", 8)), page(3, row("porte", 4))],
      labels: [label(1, "Cloisons"), label(2, "Électricité RDC"), label(3, "Sols")],
    });
    expect(perPage(result.symbols)).toEqual({ "1:2": 8 });
    expect(result.pages).toEqual([
      { file: 1, page: 2, width: 2000, height: 1400, lines: ["croix = point lumineux"] },
    ]);
    expect(result.counts.map((c) => [c.page, c.counts.portes])).toEqual([
      [1, 0],
      [2, 0],
      [3, 4],
    ]);
  });

  it("passage suivant : l'étage s'ajoute, la page déjà comptée reste telle que corrigée", () => {
    const current = counted(2, 5);
    const result = pass({
      current,
      read: [page(2, row("prise", 8)), page(7, row("spot", 6))],
      labels: [label(2, "Électricité RDC"), label(7, "Électricité R+1")],
    });
    expect(perPage(result.symbols)).toEqual({ "1:2": 5, "1:7": 6 });
    expect(result.pages.map((p) => p.page)).toEqual([2, 7]);
    expect(result.replaced).toEqual([]);
  });

  it("le plan d'électricité trouvé plus loin prend la place d'un plan sans titre", () => {
    const result = pass({
      current: counted(1, 6),
      read: [page(8, row("prise", 12))],
      labels: [label(1, "Cloisons"), label(8, "Plan électrique")],
    });
    expect(perPage(result.symbols)).toEqual({ "1:8": 12 });
  });

  it("un plan d'électricité renvoyé corrigé remplace l'ancien", () => {
    const result = pass({
      current: counted(2, 8),
      read: [page(1, [...row("prise", 8, 104), ...row("spot", 2, 600)], { file: 2 })],
      labels: [label(2, "Électricité"), label(1, "Électricité indice B", { file: 2 })],
    });
    expect(perPage(result.symbols)).toEqual({ "2:1": 10 });
    expect(result.replaced).toEqual([{ file: 1, page: 2 }]);
  });

  it("ne garde pas un plan de l'existant quand il y a un plan de projet", () => {
    const result = pass({
      read: [page(1, row("prise", 9)), page(2, row("prise", 7, 700))],
      labels: [label(1, "Électricité existante", { role: "existant" }), label(2, "Électricité")],
    });
    expect(perPage(result.symbols)).toEqual({ "1:2": 7 });
  });

  it("compte une fois un symbole du dessin montré sur deux feuilles, d'un passage à l'autre", () => {
    const blocks = (n: number, ids: number[]): DrawnBlocks => ({
      file: 1,
      page: n,
      blocks: [
        {
          type: "prise",
          block: "PRISE",
          at: ids.map((id, i) => ({ id, x: 100 + i * 150, y: 100 })),
        },
      ],
    });
    const result = pass({
      current: counted(2, 6),
      read: [page(8, [])],
      blocks: [blocks(2, [1, 2, 3, 4, 5, 6]), blocks(8, [5, 6, 7, 8, 9])],
      labels: [label(2, "Électricité RDC"), label(8, "Électricité, détail")],
    });
    expect(perPage(result.symbols)).toEqual({ "1:2": 6, "1:8": 3 });
  });

  it("rattache les symboles à la pièce tracée", () => {
    const result = pass({
      read: [page(1, row("prise", 5))],
      labels: [label(1, "Électricité")],
      traces: [
        { file: 1, page: 1, rooms: [{ name: "Séjour", contour: "0,0 500,0 500,400 0,400" }] },
      ],
    });
    expect(result.symbols.map((s) => s.room)).toEqual(["Séjour", "Séjour", "Séjour", null, null]);
  });
});

describe("countsFromPages", () => {
  const rooms = [
    { level: "RDC", file: 1, page: 1 },
    { level: "R+1", file: 1, page: 2 },
  ];
  it("additionne les étages, d'après les pièces de la page ou son titre", () => {
    const labels = [
      label(1, "Cloisons", { counts: { portes: 6, wc: 1 } }),
      label(2, "Cloisons", { counts: { portes: 4, wc: 1 } }),
      label(3, "Sols RDC", { counts: { portes: 5, wc: 0 } }),
      label(4, "Démolition RDC", { role: "existant", counts: { portes: 9, wc: 3 } }),
      label(5, "Coupe"),
    ];
    expect(countsFromPages(labels, labels, rooms)).toEqual({ portes: 10, wc: 2 });
  });
});

describe("finishesToAdd", () => {
  const room = (position: number, over = {}) => ({
    position,
    floor: null,
    walls: null,
    ceiling: null,
    tileHeightMm: null,
    floorNote: null,
    wallsNote: null,
    ceilingNote: null,
    ...over,
  });
  const notes = { floor: "Carrelage 60 x 60", walls: "Faïence ht 220 cm", ceiling: "" };

  it("remplit les pièces vides, garde les choix faits", () => {
    expect(
      finishesToAdd(
        [
          room(1),
          room(2, { floor: "parquet", floorNote: "Parquet chêne" }),
          room(3),
          room(4, { floor: "aucun" }),
        ],
        [notes, notes, null, notes],
      ),
    ).toEqual([
      {
        position: 1,
        floorNote: "Carrelage 60 x 60",
        wallsNote: "Faïence ht 220 cm",
        ceilingNote: null,
        floor: "carrelage",
        walls: "faience",
        ceiling: null,
        tileHeightMm: 2200,
      },
      {
        position: 2,
        floorNote: "Parquet chêne",
        wallsNote: "Faïence ht 220 cm",
        ceilingNote: null,
        floor: "parquet",
        walls: "faience",
        ceiling: null,
        tileHeightMm: 2200,
      },
    ]);
  });

  it("ne renvoie pas une pièce déjà complète", () => {
    const [first] = finishesToAdd([room(1)], [notes]);
    expect(finishesToAdd([room(1, first)], [notes])).toEqual([]);
  });
});
