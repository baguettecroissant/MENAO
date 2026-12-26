import { describe, expect, it } from "vitest";
import {
  badgeSpot,
  type PlanSheetInput,
  type PlanSheetRoom,
  planSheetViews,
  planWindow,
  type PlanTrace,
  roomUse,
} from "../src/index";

const room = (name: string, areaCm2: number | null, over: Partial<PlanSheetRoom> = {}) => ({
  name,
  level: null,
  areaCm2,
  perimeterMm: 12_000,
  file: 1,
  page: 1,
  wet: false,
  floor: null,
  source: "lu",
  ...over,
});
const square = (x: number, y: number, side = 200) =>
  `${x},${y} ${x + side},${y} ${x + side},${y + side} ${x},${y + side}`;
const traced = (name: string, areaCm2: number, contour: string) => ({
  name,
  areaCm2,
  perimeterMm: 12_000,
  contour,
});
const trace = (rooms: PlanTrace["rooms"], over: Partial<PlanTrace> = {}): PlanTrace => ({
  file: 1,
  page: 1,
  width: 1600,
  height: 1000,
  umPerPx: 10_000,
  spreadBp: 0,
  anchors: [],
  rooms,
  ...over,
});
const views = (over: Partial<PlanSheetInput>) =>
  planSheetViews({
    rooms: [],
    traces: [],
    symbols: [],
    symbolPages: [],
    marks: [],
    works: [],
    ...over,
  });

describe("roomUse", () => {
  it.each([
    ["Séjour / cuisine", false, "principale"],
    ["CUISINE", true, "principale"],
    ["Chambre 2", false, "chambre"],
    ["Ch. 1", false, "chambre"],
    ["S.D.B.", true, "eau"],
    ["Salle d'eau", false, "eau"],
    ["WC", false, "eau"],
    ["Dégagement", false, "circulation"],
    ["Entrée", false, "circulation"],
    ["Local technique", false, "annexe"],
    ["Bureau 3", false, "principale"],
  ] as const)("« %s » : %s → %s", (name, wet, use) => {
    expect(roomUse(name, wet)).toBe(use);
  });
});

describe("badgeSpot", () => {
  const ring = (text: string) =>
    text.split(" ").map((p) => {
      const [x = 0, y = 0] = p.split(",").map(Number);
      return { x, y };
    });
  it("se met dans le coin en haut à gauche, sans toucher les murs", () => {
    const p = badgeSpot(ring(square(100, 100, 400)), 20);
    expect(p.x).toBeGreaterThanOrEqual(128);
    expect(p.x).toBeLessThan(160);
    expect(p.y).toBeLessThan(160);
  });
  it("reste dans une pièce en L, et au plus large d'un couloir étroit", () => {
    // Le coin en haut à gauche du rectangle est hors de la pièce.
    const p = badgeSpot(ring("300,0 500,0 500,500 0,500 0,300 300,300"), 15);
    expect(p.x > 300 || p.y > 300).toBe(true);
    const c = badgeSpot(ring("0,0 600,0 600,30 0,30"), 20);
    expect(c.y).toBeCloseTo(15, 0);
  });
});

describe("planWindow", () => {
  const page = { width: 4000, height: 3000 };
  it("cadre sur le bâtiment, sans sortir de la page", () => {
    const w = planWindow(page, [
      { x: 100, y: 100 },
      { x: 1500, y: 900 },
    ]);
    expect(w.x).toBe(0);
    expect(w.y).toBe(0);
    expect(w.width).toBeGreaterThanOrEqual(1740);
    expect(w.width / w.height).toBeCloseTo(1.17, 1);
  });
  it("garde la page entière quand le plan la remplit, ou quand rien n'est placé", () => {
    const whole = { x: 0, y: 0, ...page };
    expect(planWindow(page, [])).toEqual(whole);
    expect(
      planWindow(page, [
        { x: 200, y: 200 },
        { x: 3800, y: 2800 },
      ]),
    ).toEqual(whole);
  });
  it("ne grossit pas trop autour d'un seul symbole", () => {
    const w = planWindow(page, [{ x: 3990, y: 2990 }]);
    expect(w.width).toBeGreaterThanOrEqual(1000);
    expect(w.x + w.width).toBeLessThanOrEqual(4000);
    expect(w.y + w.height).toBeLessThanOrEqual(3000);
  });
});

describe("planSheetViews", () => {
  const rooms = [
    room("Séjour", 300_000, { floor: "parquet" }),
    room("WC", 15_000, { wet: true, floor: "carrelage", source: "estime" }),
    room("Terrasse", null),
  ];
  const plan = trace([
    traced("SEJOUR", 299_000, square(100, 100)),
    traced("WC", 15_000, square(400, 100, 90)),
  ]);

  it("montre les pièces par usage, puis par sol, avec les surfaces du relevé", () => {
    const [surfaces, sols, ...rest] = views({ rooms, traces: [plan] });
    expect(rest).toEqual([]);
    expect(surfaces).toMatchObject({
      kind: "surfaces",
      file: 1,
      page: 1,
      mmPerPx: 10,
      exact: false,
    });
    if (surfaces?.kind !== "surfaces" || sols?.kind !== "sols") throw new Error("vues");
    expect(surfaces.rows).toMatchObject([
      { number: 1, name: "Séjour", areaCm2: 300_000, group: "principale", estimated: false },
      { number: 2, name: "WC", areaCm2: 15_000, group: "eau", estimated: true },
    ]);
    expect(surfaces.totals).toEqual([
      { group: "principale", areaCm2: 300_000 },
      { group: "eau", areaCm2: 15_000 },
    ]);
    expect(sols.totals).toEqual([
      { group: "carrelage", areaCm2: 15_000 },
      { group: "parquet", areaCm2: 300_000 },
    ]);
  });

  it("prend le contour tracé à la main par l'artisan", () => {
    const marks = [
      { kind: "surface" as const, name: "Terrasse", file: 1, page: 1, points: square(700, 700) },
      { kind: "surface" as const, name: "Séjour", file: 1, page: 1, points: square(90, 90, 210) },
    ];
    const corrected = [room("Séjour", 330_000, { source: "trace" }), room("Terrasse", 40_000)];
    const [v] = views({ rooms: corrected, traces: [plan], marks });
    if (v?.kind !== "surfaces") throw new Error("vue");
    expect(v.shapes.map((s) => s.points[0])).toEqual([
      { x: 90, y: 90 },
      { x: 700, y: 700 },
    ]);
  });

  it("compte les symboles par famille et par pièce", () => {
    const at = (type: string, x: number, name: string | null) =>
      ({ file: 1, page: 2, type, x, y: 5, room: name }) as PlanSheetInput["symbols"][number];
    const [v, ...rest] = views({
      symbols: [
        at("prise", 1, "Chambre 10"),
        at("prise", 2, "Chambre 2"),
        at("applique", 3, "Chambre 2"),
        at("interrupteur", 4, null),
        at("wc", 5, "Chambre 2"),
      ],
      symbolPages: [{ file: 1, page: 2, width: 800, height: 600 }],
    });
    expect(rest).toEqual([]);
    expect(v).toMatchObject({
      kind: "electricite",
      page: 2,
      width: 800,
      mmPerPx: null,
      groups: ["point_lumineux", "prise", "interrupteur"],
      rows: [
        { name: "Chambre 2", counts: [1, 1, 0] },
        { name: "Chambre 10", counts: [0, 1, 0] },
        { name: null, counts: [0, 0, 1] },
      ],
    });
  });

  it("remet les longueurs et les comptages pris à la main, avec leur quantité", () => {
    const marks = [
      { kind: "longueur" as const, name: "Plinthe", file: 1, page: 1, points: "0,0 100,0" },
      { kind: "comptage" as const, name: "Spots", file: 1, page: 1, points: "5,5 9,9" },
    ];
    const works = [
      { name: "Plinthe", quantityMilli: 1000, source: "trace" },
      { name: "Spots", quantityMilli: 9000, source: "ecrit" },
    ];
    const v = views({ traces: [trace([])], marks, works })[0];
    expect(v).toMatchObject({
      kind: "mesures",
      rows: [
        { number: 1, name: "Plinthe", quantityMilli: 1000 },
        { number: 2, name: "Spots", quantityMilli: null },
      ],
    });
  });

  it("ne montre rien sans contour ni symbole, ou sans la taille de l'image", () => {
    expect(views({ rooms })).toEqual([]);
    const lost = { kind: "longueur" as const, name: "Mur", file: 2, page: 1, points: "0,0 1,1" };
    expect(views({ traces: [plan], marks: [lost] })).toEqual([]);
  });
});
