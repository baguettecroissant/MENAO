import { describe, expect, it } from "vitest";
import {
  addsLevel,
  countAcrossLevels,
  countsAcrossLevels,
  followCounts,
  knownRoomsText,
  levelsIn,
  MAX_DETAILED_PAGES,
  mergeAddedCounts,
  mergeAddedRooms,
  mergeAddedWorks,
  pageLevels,
  existingPages,
  pagesToRead,
  planCoverage,
  planLevelKey,
  replacedSymbolPages,
  type RoomOnFile,
  type RoomRead,
  type WorkOnFile,
  type WorkRead,
} from "../src/plan-additions";

const read = (over: Partial<RoomRead>): RoomRead => ({
  level: "RDC",
  name: "Séjour",
  areaCm2: 324_000,
  perimeterMm: 23_000,
  heightMm: 2500,
  file: 2,
  page: 1,
  ...over,
});
const known = (id: string, over: Partial<RoomRead>): RoomOnFile => ({
  ...read({ file: 1, ...over }),
  id,
});

describe("planLevelKey", () => {
  it("ramène les façons d'écrire un étage au même nom", () => {
    expect(["RDC", "Rez-de-chaussée", "Plan du rez de chaussée"].map(planLevelKey)).toEqual([
      "0",
      "0",
      "0",
    ]);
    expect(["R+1", "1er étage", "Étage", "Étage 1", "R + 1"].map(planLevelKey)).toEqual(
      Array(5).fill("1"),
    );
    expect(["R+2", "2ème étage", "Second étage"].map(planLevelKey)).toEqual(["2", "2", "2"]);
    expect(["Sous-sol", "R-1", "Sous sol 2"].map(planLevelKey)).toEqual(["-1", "-1", "-2"]);
    expect(["Niveau 0", "Niveau 1", "N2", "Niveau -1"].map(planLevelKey)).toEqual([
      "0",
      "1",
      "2",
      "-1",
    ]);
    expect(planLevelKey("Combles")).toBe("combles");
    expect([null, "", "  "].map(planLevelKey)).toEqual([null, null, null]);
  });
});

describe("levelsIn", () => {
  it("retrouve les étages dans le titre d'un plan", () => {
    expect(levelsIn("Sols et peintures RDC et R+1")).toEqual(["0", "1"]);
    expect(levelsIn("Électricité du 1er étage, étage 1")).toEqual(["1"]);
    expect(levelsIn("Cloisons, sous-sol puis 2e étage")).toEqual(["-1", "2"]);
    expect(levelsIn("Coupe AA")).toEqual([]);
  });
});

describe("mergeAddedRooms", () => {
  const ground = [
    known("a", {}),
    known("b", { name: "Cuisine", areaCm2: 120_000 }),
    known("c", { name: "Chambre 1", areaCm2: 110_000 }),
    known("d", { name: "Bureau", areaCm2: 90_000 }),
  ];

  it("ajoute l'étage d'un nouveau plan sans toucher au reste", () => {
    const upstairs = [
      read({ level: "R+1", name: "Chambre 2" }),
      read({ level: "R+1", name: "Séjour", areaCm2: 200_000 }),
    ];
    expect(mergeAddedRooms(ground, upstairs)).toEqual({
      rooms: upstairs,
      fills: [],
      revisions: [],
    });
  });

  it("ne reprend pas les pièces d'un plan du même étage, même écrit autrement", () => {
    const same = [
      read({ level: "Rez-de-chaussée", name: "SEJOUR", areaCm2: 324_500 }),
      read({ name: "Cuisine", areaCm2: 120_000 }),
    ];
    expect(mergeAddedRooms(ground, same)).toEqual({ rooms: [], fills: [], revisions: [] });
  });

  it("remplit ce qui manquait, sans remplacer ce qui est là", () => {
    const result = mergeAddedRooms(
      [known("a", { areaCm2: null, perimeterMm: null, heightMm: 2700 })],
      [read({ heightMm: 2500 })],
    );
    expect(result).toEqual({
      rooms: [],
      fills: [{ id: "a", areaCm2: 324_000, perimeterMm: 23_000, heightMm: null }],
      revisions: [],
    });
  });

  it("propose la surface d'une nouvelle version, et dit la pièce ajoutée et celle qui a disparu", () => {
    const next = [
      read({ areaCm2: 351_000, perimeterMm: 24_000 }),
      read({ name: "Cuisine", areaCm2: 120_000 }),
      read({ name: "Chambre 1", areaCm2: 110_000 }),
      read({ name: "Cellier", areaCm2: 40_000 }),
    ];
    const result = mergeAddedRooms(ground, next);
    expect(result.rooms.map((r) => r.name)).toEqual(["Cellier"]);
    expect(result.fills).toEqual([]);
    expect(result.revisions).toEqual([
      { id: "a", areaCm2: 351_000, perimeterMm: 24_000, file: 2, page: 1 },
      { id: "d", areaCm2: null, perimeterMm: null, file: 2, page: 1 },
    ]);
  });

  it("ne dit pas disparue une pièce d'un autre étage dessinée sur la même page", () => {
    const next = [
      read({ areaCm2: 351_000 }),
      read({ name: "Cuisine", areaCm2: 120_000 }),
      read({ name: "Chambre 1", areaCm2: 110_000 }),
      read({ name: "Bureau", areaCm2: 90_000 }),
    ];
    const both = [...ground, known("e", { level: "R+1", name: "Chambre 2" })];
    expect(mergeAddedRooms(both, next).revisions.map((r) => r.id)).toEqual(["a"]);
  });

  it("un plan partiel sans changement ne fait disparaître aucune pièce", () => {
    const part = [read({}), read({ name: "Cuisine", areaCm2: 120_000 })];
    expect(mergeAddedRooms(ground, part).revisions).toEqual([]);
  });

  it("rapproche deux pièces du même nom par leur surface", () => {
    const two = [
      known("x", { name: "WC", areaCm2: 15_000 }),
      known("y", { name: "WC", areaCm2: 22_000 }),
    ];
    const result = mergeAddedRooms(two, [
      read({ name: "WC", areaCm2: 22_100 }),
      read({ name: "WC", areaCm2: 17_500 }),
    ]);
    expect(result.rooms).toEqual([]);
    expect(result.revisions).toEqual([
      { id: "x", areaCm2: 17_500, perimeterMm: 23_000, file: 2, page: 1 },
    ]);
  });

  it("un niveau inconnu ne crée pas de doublon", () => {
    expect(mergeAddedRooms(ground, [read({ level: null })]).rooms).toEqual([]);
  });

  it("préfère la pièce du même étage à une pièce plus proche d'un étage inconnu", () => {
    const result = mergeAddedRooms(
      [known("sans", { level: null }), known("avec", { areaCm2: 300_000 })],
      [read({})],
    );
    expect(result.revisions.map((r) => r.id)).toEqual(["avec"]);
  });

  it("dit au modèle les pièces déjà relevées, par étage", () => {
    expect(
      knownRoomsText([
        { level: "RDC", name: "Séjour" },
        { level: "R+1", name: "Chambre 1" },
        { level: "RDC", name: "Cuisine" },
        { level: null, name: "Garage" },
      ]),
    ).toBe("RDC : Séjour, Cuisine ; R+1 : Chambre 1 ; Garage");
  });
});

describe("mergeAddedWorks", () => {
  const work = (over: Partial<WorkRead>): WorkRead => ({
    name: "Terrain à décaper",
    quantityMilli: 850_000,
    trade: "terrassier",
    file: 2,
    page: 1,
    ...over,
  });
  const onFile = (id: string, over: Partial<WorkOnFile>): WorkOnFile => ({
    id,
    name: "Terrain à décaper",
    quantityMilli: 850_000,
    trade: "terrassier",
    room: null,
    removal: false,
    ...over,
  });

  it("n'ajoute que les ouvrages nouveaux, une seule fois", () => {
    const result = mergeAddedWorks(
      [onFile("a", {})],
      [work({}), work({ name: "Clôture" }), work({ name: "CLOTURE" })],
    );
    expect(result.works.map((w) => w.name)).toEqual(["Clôture"]);
    expect(result.revisions).toEqual([]);
  });

  it("propose une quantité différente, ou celle qui manquait", () => {
    const result = mergeAddedWorks(
      [onFile("a", {}), onFile("b", { name: "Clôture", quantityMilli: null })],
      [work({ quantityMilli: 920_000 }), work({ name: "Clôture", quantityMilli: 42_000, page: 3 })],
    );
    expect(result).toEqual({
      works: [],
      revisions: [
        { id: "a", quantityMilli: 920_000, file: 2, page: 1 },
        { id: "b", quantityMilli: 42_000, file: 2, page: 3 },
      ],
    });
  });

  it("ne propose rien pour une unité par défaut ou une surface de pièce", () => {
    const current = [
      onFile("a", { name: "Porte coulissante", quantityMilli: 3000 }),
      onFile("b", { name: "Parquet", room: "Séjour", quantityMilli: 32_000 }),
    ];
    const added = [
      work({ name: "Porte coulissante", quantityMilli: 1000, source: "unite" }),
      work({ name: "Parquet", room: "Séjour", quantityMilli: 35_000, source: "calcul" }),
    ];
    expect(mergeAddedWorks(current, added)).toEqual({ works: [], revisions: [] });
  });

  it("distingue la dépose de la pose, et la pièce", () => {
    const result = mergeAddedWorks(
      [onFile("a", { name: "Cloison", room: "Séjour" })],
      [
        work({ name: "Cloison", room: "Séjour", removal: true }),
        work({ name: "Cloison", room: "Cuisine" }),
        work({ name: "Cloison", room: "SEJOUR" }),
      ],
    );
    expect(result.works.map((w) => [w.room, w.removal === true])).toEqual([
      ["Séjour", true],
      ["Cuisine", false],
    ]);
  });

  it("reconnaît une menuiserie à son repère", () => {
    const result = mergeAddedWorks(
      [onFile("a", { name: "F-01 · Fenêtre · 120 × 135 cm", quantityMilli: 1000 })],
      [
        work({ name: "F01 · Fenêtre 2 vantaux", quantityMilli: 1000 }),
        work({ name: "F-02 · Fenêtre", quantityMilli: 1000 }),
      ],
    );
    expect(result.works.map((w) => w.name)).toEqual(["F-02 · Fenêtre"]);
    expect(result.revisions).toEqual([]);
  });
});

describe("éléments comptés", () => {
  it("ajoute ceux d'un nouvel étage, sinon remplit seulement les vides", () => {
    const now = { portes: 6, wc: null };
    expect(mergeAddedCounts(now, { portes: 4, wc: 1 }, true)).toEqual({ portes: 10, wc: 1 });
    expect(mergeAddedCounts(now, { portes: 4, wc: 1 }, false)).toEqual({ portes: 6, wc: 1 });
  });

  it("reconnaît un nouvel étage", () => {
    const rdc = [{ level: "RDC" }];
    expect(addsLevel(rdc, [{ level: "1er étage" }])).toBe(true);
    expect(addsLevel(rdc, [{ level: "Rez-de-chaussée" }, { level: null }])).toBe(false);
    expect(addsLevel([{ level: null }], [{ level: "R+1" }])).toBe(false);
    expect(addsLevel([], [{ level: "R+1" }])).toBe(false);
  });

  it("additionne les étages, jamais deux plans du même étage", () => {
    expect(
      countAcrossLevels([
        { levels: ["0"], count: 6 },
        { levels: ["0"], count: 5 },
        { levels: ["1"], count: 4 },
        { levels: [], count: 6 },
      ]),
    ).toBe(10);
    // Les deux étages sur la même feuille, puis chacun à part.
    expect(
      countAcrossLevels([
        { levels: ["0", "1"], count: 11 },
        { levels: ["0"], count: 6 },
        { levels: ["1"], count: 4 },
        { levels: ["2"], count: 2 },
      ]),
    ).toBe(13);
    expect(countAcrossLevels([{ levels: [], count: 3 }])).toBe(3);
    expect(countAcrossLevels([])).toBe(0);
  });

  it("compte chaque élément sur tout le projet, sans rendre de compte nul", () => {
    expect(
      countsAcrossLevels([
        { levels: ["0"], counts: { portes: 6, wc: 1 } },
        { levels: ["1"], counts: { portes: 4, douches: 0 } },
      ]),
    ).toEqual({ portes: 10, wc: 1 });
  });

  it("donne les étages dessinés sur une page", () => {
    const levels = pageLevels([
      { level: "RDC", file: 1, page: 1 },
      { level: "R+1", file: 1, page: 1 },
      { level: "Rez-de-chaussée", file: 1, page: null },
      { level: null, file: 2, page: 1 },
    ]);
    expect(levels(1, 1)).toEqual(["0", "1"]);
    expect(levels(2, 1)).toEqual([]);
  });

  it("suit le nouveau calcul sauf là où l'artisan a corrigé", () => {
    expect(
      followCounts(
        { portes: 6, wc: 3, douches: null, eviers: 1 },
        { portes: 6, wc: 1 },
        { portes: 10, wc: 2, douches: 1 },
      ),
    ).toEqual({ portes: 10, wc: 3, douches: 1, eviers: 1 });
  });
});

describe("pages lues", () => {
  const pdf = (n: number, pageCount?: number) => ({
    kind: "pdf",
    pages: Array.from({ length: n }, (_, i) => ({ page: i + 1 })),
    pageCount,
  });

  it("ramène les pages lues à celles qui existent", () => {
    const niveau = (file: number, page: number) => ({ file, page, type: "niveau" });
    const files = [{ kind: "jpg" }, { kind: "pdf", pageCount: 3 }, { kind: "pdf" }];
    // Photo : une seule page, même si la lecture en numérote deux autres.
    expect(existingPages([niveau(1, 2), niveau(1, 3)], files)).toEqual([niveau(1, 1)]);
    expect(existingPages([niveau(2, 3), niveau(2, 4), niveau(3, 9), niveau(4, 1)], files)).toEqual([
      niveau(2, 3),
      niveau(3, 9),
    ]);
  });
  it("liste les pages qui restent, dans l'ordre des plans", () => {
    const files = [pdf(2), { kind: "jpg" }];
    expect(pagesToRead(files, [{ file: 1, page: 1 }])).toEqual([
      { file: 1, page: 2 },
      { file: 2, page: 1 },
    ]);
  });

  it("s'arrête au nombre de pages lues en détail par dossier", () => {
    const files = [pdf(24), pdf(24)];
    const first = pagesToRead(files, []);
    expect(first).toHaveLength(MAX_DETAILED_PAGES);
    expect(pagesToRead(files, first)).toEqual([]);
  });

  it("dit ce qui est lu, ce qui reste et ce qui ne le sera pas", () => {
    expect(planCoverage([pdf(3), { kind: "jpg" }], 2, [{ file: 1, page: 1 }])).toEqual({
      unread: [],
      total: 4,
      read: 1,
      left: 3,
      beyond: 0,
    });
    // PDF de 40 pages dont 24 rendues, plus un plan déposé et pas encore lu.
    const read = Array.from({ length: 24 }, (_, i) => ({ file: 1, page: i + 1 }));
    expect(planCoverage([pdf(24, 40), { kind: "jpg" }], 1, read)).toEqual({
      unread: [2],
      total: 40,
      read: 24,
      left: 0,
      beyond: 16,
    });
  });
});

describe("replacedSymbolPages", () => {
  const page = (file: number, over = {}) => ({ file, page: 1, width: 2000, height: 1400, ...over });
  const symbols = (file: number, n: number, dx = 0) =>
    Array.from({ length: n }, (_, i) => ({
      file,
      page: 1,
      type: i % 2 ? "prise" : "interrupteur",
      x: 100 + i * 150 + dx,
      y: 300,
    }));

  it("reconnaît le même plan renvoyé corrigé", () => {
    expect(
      replacedSymbolPages(
        { pages: [page(1)], symbols: symbols(1, 8) },
        { pages: [page(2)], symbols: [...symbols(2, 8, 10).slice(1), ...symbols(2, 1, 1500)] },
      ),
    ).toEqual([page(1)]);
  });

  it("garde le plan d'un autre étage", () => {
    expect(
      replacedSymbolPages(
        { pages: [page(1)], symbols: symbols(1, 8) },
        { pages: [page(2)], symbols: symbols(2, 8, 75) },
      ),
    ).toEqual([]);
  });

  it("compare deux images de tailles différentes, pas deux formats", () => {
    const half = symbols(2, 8).map((s) => ({ ...s, x: s.x / 2, y: s.y / 2 }));
    expect(
      replacedSymbolPages(
        { pages: [page(1)], symbols: symbols(1, 8) },
        { pages: [page(2, { width: 1000, height: 700 })], symbols: half },
      ),
    ).toEqual([page(1)]);
    expect(
      replacedSymbolPages(
        { pages: [page(1)], symbols: symbols(1, 8) },
        { pages: [page(2, { height: 2000 })], symbols: symbols(2, 8) },
      ),
    ).toEqual([]);
  });
});
