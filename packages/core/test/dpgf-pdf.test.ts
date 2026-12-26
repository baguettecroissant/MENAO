import { describe, expect, it } from "vitest";
import { type PdfRule, type PdfTablePage, readDpgfPages, rulesOfPath } from "../src";

/** Élément qui existe forcément. */
function nth<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new RangeError("absent");
  return item;
}

const LINE = 12;
const SIZE = 10;
/** Largeur d'un texte dans une police régulière : assez juste pour essayer les retours à la ligne. */
const width = (text: string) => text.length * SIZE * 0.5;

type Column = { title: string; x: number; to: number; right?: boolean };
type Row = { cells: (string | null)[]; small?: string[] };
type Options = {
  columns: Column[];
  rows: Row[];
  align?: "haut" | "milieu" | "bas";
  rules?: "tous" | "verticaux" | "aucun";
  pad?: number;
  /** Rangs par page, en-tête répété ou non. */
  perPage?: number;
  repeat?: boolean;
  footer?: (page: number, count: number) => string;
};

/** Tableau mis en page comme un PDF : mots placés, traits, retours à la ligne dans les cases. */
function table(options: Options): PdfTablePage[] {
  const { columns, rows, align = "milieu", rules = "tous", pad = 4 } = options;
  const wrap = (text: string, room: number) =>
    text.split(" ").reduce<string[]>((lines, word) => {
      const last = lines[lines.length - 1];
      if (last !== undefined && width(`${last} ${word}`) <= room) {
        lines[lines.length - 1] = `${last} ${word}`;
      } else lines.push(word);
      return lines;
    }, []);
  const chunks: Row[][] = [];
  const perPage = options.perPage ?? rows.length;
  for (let i = 0; i < rows.length; i += perPage) chunks.push(rows.slice(i, i + perPage));
  return chunks.map((chunk, page) => {
    const items: PdfTablePage["items"][number][] = [];
    const drawn: PdfRule[] = [];
    let y = 800;
    const top = y;
    const put = (str: string, x: number, at: number, height = SIZE) =>
      items.push({ str, x, y: at, width: (width(str) * height) / SIZE, height });
    const across = (at: number) => {
      if (rules === "tous") {
        drawn.push({
          x0: nth(columns, 0).x,
          x1: nth(columns, columns.length - 1).to,
          y0: at,
          y1: at,
        });
      }
    };
    const row = (cells: (string | null)[], small: string[] = []) => {
      const lines = cells.map((cell, c) =>
        cell ? wrap(cell, nth(columns, c).to - nth(columns, c).x - 6) : [],
      );
      const tall = Math.max(1, ...lines.map((l) => l.length)) + small.length * 0.75;
      lines.forEach((cell, c) => {
        const spare = tall - cell.length;
        const extra = nth(columns, c).title.startsWith("Dés") ? 0 : spare;
        const from = align === "haut" ? 0 : align === "milieu" ? extra / 2 : extra;
        cell.forEach((text, n) => {
          const { x, to, right } = nth(columns, c);
          put(text, right ? to - 3 - width(text) : x + 3, y - pad - SIZE - (from + n) * LINE);
        });
        if (nth(columns, c).title.startsWith("Dés")) {
          small.forEach((text, n) =>
            put(text, nth(columns, c).x + 3, y - pad - SIZE - cell.length * LINE - n * 9 + 2, 7),
          );
        }
      });
      y -= tall * LINE + pad * 2;
      across(y);
    };
    across(y);
    if (page === 0 || options.repeat !== false) row(columns.map((c) => c.title));
    chunk.forEach((r) => row(r.cells, r.small));
    if (rules !== "aucun") {
      for (const x of [...columns.map((c) => c.x), nth(columns, columns.length - 1).to]) {
        drawn.push({ x0: x, x1: x, y0: y, y1: top });
      }
    }
    if (options.footer) put(options.footer(page + 1, chunks.length), 30, 20, 7);
    return { items, rules: drawn };
  });
}

const COLUMNS: Column[] = [
  { title: "N°", x: 30, to: 70 },
  { title: "Désignation", x: 70, to: 300 },
  { title: "U", x: 300, to: 340 },
  { title: "Qté", x: 340, to: 400, right: true },
  { title: "PU HT", x: 400, to: 460, right: true },
  { title: "Total HT", x: 460, to: 530, right: true },
];
const LONG =
  "Cloison de distribution 72/48 à parements en plaques de plâtre avec isolation en laine minérale de 45 mm";
const ROWS: Row[] = [
  { cells: [null, "LOT 04 - CLOISONS DOUBLAGES ET FAUX PLAFONDS DU BATIMENT A", null, null] },
  { cells: ["4.1", "Cloisons", null, null] },
  { cells: ["4.1.1", LONG, "m²", "1 245,50"] },
  { cells: ["4.1.2", "Plus-value hydrofuge", "m²", "64,20"] },
  { cells: ["4.2", "Faux plafonds", null, null] },
  { cells: ["4.2.1", "Trappe de visite", "U", "6"] },
  {
    cells: ["4.2.2", "Joue verticale de faux plafond, compris bande armée et ponçage", "ml", "18"],
  },
  { cells: ["4.2.3", "Nettoyage", "Ens", "1"] },
];
const READ = [
  ["LOT 04 - CLOISONS DOUBLAGES ET FAUX PLAFONDS DU BATIMENT A", null, null],
  ["Cloisons", null, null],
  [LONG, "m2", 1_245_500],
  ["Plus-value hydrofuge", "m2", 64_200],
  ["Faux plafonds", null, null],
  ["Trappe de visite", "u", 6_000],
  ["Joue verticale de faux plafond, compris bande armée et ponçage", "ml", 18_000],
  ["Nettoyage", "forfait", 1_000],
];
const read = (pages: PdfTablePage[]) =>
  readDpgfPages(pages)?.rows.map((r) => [r.designation, r.unit, r.quantityMilli]);

describe("DPGF en PDF lu comme un tableau", () => {
  for (const align of ["haut", "milieu", "bas"] as const) {
    for (const rules of ["tous", "verticaux", "aucun"] as const) {
      it(`cases alignées en ${align}, traits : ${rules}`, () => {
        expect(read(table({ columns: COLUMNS, rows: ROWS, align, rules }))).toEqual(READ);
      });
    }
  }

  it("garde les numéros, les lots et les prix de l'architecte vides", () => {
    const found = readDpgfPages(table({ columns: COLUMNS, rows: ROWS }));
    expect(found?.rows[2]).toMatchObject({
      kind: "poste",
      code: "4.1.1",
      lot: "LOT 04 - CLOISONS DOUBLAGES ET FAUX PLAFONDS DU BATIMENT A",
      unitLabel: "m²",
      sheetRow: null,
    });
    expect(found?.warnings).toEqual([]);
  });

  it("suit le tableau de page en page, en-tête répété ou non, sans les pieds de page", () => {
    const rows = Array.from({ length: 12 }, () => ROWS).flat();
    for (const repeat of [true, false]) {
      const pages = table({
        columns: COLUMNS,
        rows,
        perPage: 9,
        repeat,
        footer: (page, count) => `DPGF indice A - Page ${page} / ${count}`,
      });
      expect(read(pages)).toEqual(Array.from({ length: 12 }, () => READ).flat());
    }
  });

  it("prend un titre de colonne entier, même sur deux ou trois lignes", () => {
    const named = (title: string) => COLUMNS.map((c, i) => (i === 1 ? { ...c, title } : c));
    const long = "Désignation et consistance des ouvrages à exécuter sur le chantier";
    for (const align of ["haut", "milieu", "bas"] as const) {
      expect(read(table({ columns: named(long), rows: ROWS, align }))).toEqual(READ);
    }
    // Sans trait : les mots de titre se reconnaissent.
    const narrow = COLUMNS.map((c) =>
      c.title === "Total HT" ? { ...c, title: "Montant total HT en euros" } : c,
    );
    expect(read(table({ columns: narrow, rows: ROWS, rules: "aucun" }))).toEqual(READ);
  });
  it("écarte les totaux et les textes en petit sous les postes", () => {
    const rows = ROWS.map((r) =>
      r.cells[2] ? { ...r, small: ["compris fourniture, transport, pose et", "sujétions."] } : r,
    );
    rows.push({ cells: [null, "TOTAL GÉNÉRAL HT", null, null, null, "0,00"] });
    expect(read(table({ columns: COLUMNS, rows }))).toEqual(READ);
  });

  it("ne mélange pas une colonne inconnue avec ses voisines", () => {
    const columns = [
      nth(COLUMNS, 0),
      { title: "Désignation", x: 70, to: 260 },
      { title: "Localisation", x: 260, to: 330 },
      { title: "U", x: 330, to: 360 },
      { title: "Qté", x: 360, to: 420, right: true },
    ];
    const rows = [
      { cells: ["1.1", "Dépose de cloison", "RDC", "m²", "12,5"] },
      { cells: ["1.2", "Porte isoplane", "Étage", "U", "3"] },
      { cells: ["1.3", "Plinthe bois", "RDC", "ml", "45"] },
    ];
    const found = readDpgfPages(table({ columns, rows }));
    expect(found?.rows.map((r) => [r.designation, r.unitLabel, r.quantityMilli])).toEqual([
      ["Dépose de cloison", "m²", 12_500],
      ["Porte isoplane", "U", 3_000],
      ["Plinthe bois", "ml", 45_000],
    ]);
    expect(found?.warnings).toEqual(["sans_colonne_prix"]);
  });

  it("sépare la quantité et l'unité écrites dans la même case, et le numéro de la désignation", () => {
    const columns = [
      { title: "Désignation des ouvrages", x: 30, to: 300 },
      { title: "Quantité", x: 300, to: 400 },
      { title: "PU HT", x: 400, to: 460, right: true },
    ];
    const rows = [
      { cells: ["2.1 Dépose de cloison", "12,50 m²"] },
      { cells: ["2.2 Porte isoplane", "3 u"] },
      { cells: ["2.3 Chape", "1.250,00 m²"] },
    ];
    const found = readDpgfPages(table({ columns, rows }));
    expect(found?.rows.map((r) => [r.code, r.designation, r.unit, r.quantityMilli])).toEqual([
      ["2.1", "Dépose de cloison", "m2", 12_500],
      ["2.2", "Porte isoplane", "u", 3_000],
      ["2.3", "Chape", "m2", 1_250_000],
    ]);
  });

  it("renonce quand le tableau n'est pas sûr : scan, texte courant, quantités illisibles", () => {
    expect(readDpgfPages([{ items: [], rules: [] }])).toBeNull();
    const prose = Array.from({ length: 30 }, (_, i) => ({
      str: "Le titulaire du lot devra la fourniture et la pose des ouvrages.",
      x: 40,
      y: 780 - i * 14,
      width: 320,
      height: 10,
    }));
    expect(readDpgfPages([{ items: prose, rules: [] }])).toBeNull();
    const rows = ROWS.map((r) =>
      r.cells[2] ? { cells: [...r.cells.slice(0, 3), "voir plan"] } : r,
    );
    expect(readDpgfPages(table({ columns: COLUMNS, rows }))).toBeNull();
  });
});

describe("traits d'un PDF", () => {
  it("place les segments d'un tracé et referme les rectangles", () => {
    const square = [0, 0, 0, 1, 10, 0, 1, 10, 5, 1, 0, 5, 4];
    expect(rulesOfPath(square, [2, 0, 0, 2, 100, 50])).toEqual([
      { x0: 100, y0: 50, x1: 120, y1: 50 },
      { x0: 120, y0: 50, x1: 120, y1: 60 },
      { x0: 100, y0: 60, x1: 120, y1: 60 },
      { x0: 100, y0: 50, x1: 100, y1: 60 },
    ]);
  });
});
