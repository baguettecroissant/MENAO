import { describe, expect, it } from "vitest";
import {
  BUILDING_KEYS,
  buildingFromReading,
  buildingPages,
  buildingPosts,
  EMPTY_BUILDING,
  growOutline,
  insertOnEdge,
  isOutdoorRoom,
  measureContour,
  normalizePlanCounts,
  outlineOfRooms,
  parseBuilding,
  parseSavedBuilding,
  partitionsOf,
  planTakeoff,
  rectangleSides,
  sameBuildingWork,
  type Building,
  type PlanPoint,
} from "../src/index";

const box = (x: number, y: number, w: number, h: number): PlanPoint[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
// 10 mm par pixel. Deux chambres, un couloir et un séjour, cloisons de 7 cm.
const flat = [
  box(100, 100, 400, 300),
  box(507, 100, 393, 300),
  box(100, 407, 800, 100),
  box(100, 514, 800, 400),
];

/** Maison de 10 × 8 m, sur deux niveaux. */
const house: Building = {
  ...EMPTY_BUILDING,
  areaCm2: 800_000,
  perimeterMm: 36_000,
  sidesMm: [10_000, 8_000],
  wallMm: 300,
  levels: 2,
  facadeMm: 5600,
  roomMm: 2500,
  openingsCm2: 180_000,
};
const all = ["terrassier", "macon", "plaquiste", "facadier", "couvreur", "etancheur"];
const post = (b: Building, key: string) => {
  const found = buildingPosts(b, all).find((p) => p.key === key);
  if (!found) throw new Error(`poste absent : ${key}`);
  return found;
};

describe("contour du bâtiment tiré des pièces", () => {
  it("réunit les pièces par-dessus les cloisons", () => {
    const outline = outlineOfRooms(flat, 10);
    expect(outline?.inner).toHaveLength(4);
    const inner = measureContour(outline?.inner ?? [], { mmPerPx: 10 });
    // 8,00 × 8,14 m, à 5 cm près.
    expect(Math.abs((inner?.areaCm2 ?? 0) - 651_200)).toBeLessThan(9_000);
    expect(Math.abs((inner?.perimeterMm ?? 0) - 32_280)).toBeLessThan(250);
  });

  it("ajoute l'épaisseur des murs extérieurs", () => {
    const outline = outlineOfRooms(flat, 10, 300);
    const outer = measureContour(outline?.outer ?? [], { mmPerPx: 10 });
    // 8,60 × 8,74 m.
    expect(Math.abs((outer?.areaCm2 ?? 0) - 751_640)).toBeLessThan(10_000);
  });

  it("déduit la longueur des cloisons des périmètres", () => {
    // 3 m entre les chambres, deux fois 8 m de part et d'autre du couloir.
    const length = outlineOfRooms(flat, 10)?.partitionsMm ?? 0;
    expect(Math.abs(length - 19_000)).toBeLessThan(400);
  });

  it("garde un angle rentrant", () => {
    const outline = outlineOfRooms([box(0, 0, 800, 400), box(0, 407, 300, 400)], 10);
    expect(outline?.inner).toHaveLength(6);
  });

  it("suit un plan dessiné de travers", () => {
    const turn = (points: PlanPoint[]) =>
      points.map(({ x, y }) => ({ x: 600 + x * 0.94 - y * 0.342, y: x * 0.342 + y * 0.94 }));
    const outline = outlineOfRooms(flat.map(turn), 10);
    const inner = measureContour(outline?.inner ?? [], { mmPerPx: 10 });
    expect(outline?.inner.length).toBeLessThanOrEqual(8);
    expect(Math.abs((inner?.areaCm2 ?? 0) - 651_200)).toBeLessThan(20_000);
  });

  it("ne dit rien des cloisons quand des pièces manquent", () => {
    const outline = outlineOfRooms(
      [box(0, 0, 800, 100), box(0, 107, 100, 600), box(700, 107, 100, 600), box(0, 714, 800, 100)],
      10,
    );
    expect(outline?.inner).toHaveLength(4);
    expect(outline?.partitionsMm).toBeNull();
  });

  it("ne propose rien pour des pièces éparses, ou sans échelle", () => {
    expect(outlineOfRooms([box(0, 0, 300, 300), box(900, 900, 300, 300)], 10)).toBeNull();
    expect(outlineOfRooms(flat, 0)).toBeNull();
    expect(outlineOfRooms([], 10)).toBeNull();
  });

  it("agrandit un contour quel que soit son sens", () => {
    const square = box(0, 0, 100, 100);
    for (const points of [square, [...square].reverse()]) {
      const grown = growOutline(points, 10);
      expect(Math.min(...grown.map((p) => p.x))).toBeCloseTo(-10);
      expect(Math.max(...grown.map((p) => p.y))).toBeCloseTo(110);
    }
  });

  it("reconnaît un rectangle et ses deux côtés", () => {
    expect(rectangleSides(box(0, 0, 800, 1000), 10)).toEqual([10_000, 8_000]);
    expect(rectangleSides([...box(0, 0, 800, 1000), { x: -200, y: 500 }], 10)).toBeNull();
    const skewed = [
      { x: 0, y: 0 },
      { x: 800, y: 0 },
      { x: 900, y: 500 },
      { x: 0, y: 500 },
    ];
    expect(rectangleSides(skewed, 10)).toBeNull();
  });
});

describe("postes du bâtiment", () => {
  it("dallage, fondations et plancher d'étage", () => {
    expect(post(house, "dallage")).toMatchObject({ kind: "surface", quantityMilli: 80_000 });
    expect(post(house, "fondations")).toMatchObject({ kind: "lineaire", quantityMilli: 36_000 });
    expect(post(house, "plancher")).toMatchObject({ quantityMilli: 80_000 });
    expect(buildingPosts({ ...house, levels: 1 }, all).some((p) => p.key === "plancher")).toBe(
      false,
    );
  });

  it("murs : périmètre par hauteur, moins les ouvertures", () => {
    expect(post(house, "murs")).toMatchObject({
      quantityMilli: 183_600,
      detail: "36,00 m × 5,60 m − 18,00 m² d'ouvertures",
    });
  });

  it("ne compte rien deux fois quand deux lots se partagent un ouvrage", () => {
    const name = (key: string, trades: string[]) =>
      buildingPosts(house, trades).find((p) => p.key === key)?.name;
    expect(name("fondations", ["macon"])).toBe("Fondations filantes, fouille comprise");
    expect(name("fondations", all)).toMatch(/fouille non comprise/);
    expect(name("ravalement", ["facadier"])).toBe("Peinture des façades");
    expect(name("ravalement", all)).toBe("Enduit monocouche des façades");
  });

  it("ajoute les pignons d'un toit à deux pans", () => {
    const b: Building = { ...house, roof: "pente", slopeValue: 30, slopeUnit: "pourcent", pans: 2 };
    // Deux triangles de 8 m de base et 1,20 m de haut.
    expect(post(b, "murs")).toMatchObject({
      quantityMilli: 193_200,
      detail: "36,00 m × 5,60 m − 18,00 m² d'ouvertures + 9,60 m² de pignons",
    });
    expect(post({ ...b, pans: 4 }, "murs").quantityMilli).toBe(183_600);
    expect(post({ ...b, sidesMm: null }, "murs").quantityMilli).toBe(183_600);
  });

  it("façades et échafaudage", () => {
    expect(post(house, "ravalement").quantityMilli).toBe(183_600);
    expect(post(house, "echafaudage")).toMatchObject({
      quantityMilli: 201_600,
      detail: "36,00 m × 5,60 m",
    });
  });

  it("doublage à l'intérieur des murs, sur chaque niveau", () => {
    // Périmètre intérieur : 36 − 8 × 0,30 = 33,60 m.
    expect(post(house, "doublage")).toMatchObject({
      quantityMilli: 150_000,
      detail: "33,60 m × 2,50 m × 2 niveaux − 18,00 m² d'ouvertures",
    });
  });

  it("cloisons, vide pour plein", () => {
    expect(post({ ...house, partitionsMm: 42_000 }, "cloisons")).toMatchObject({
      quantityMilli: 105_000,
      detail: "42,00 m × 2,50 m, portes non déduites",
    });
    expect(post(house, "cloisons")).toMatchObject({ quantityMilli: null, needs: "cloisons" });
  });

  it("toit en pente : débord, pente et gouttières", () => {
    const b: Building = {
      ...house,
      roof: "pente",
      slopeValue: 30,
      slopeUnit: "pourcent",
      overhangMm: 500,
      pans: 4,
    };
    // 80 + 36 × 0,50 + 4 × 0,25 = 99 m² au sol, × 1,044.
    expect(post(b, "couverture")).toMatchObject({
      quantityMilli: 103_360,
      detail: "99,00 m² au sol, débords compris × 1,044 (pente 30 %)",
    });
    expect(post(b, "charpente").quantityMilli).toBe(103_360);
    expect(post(b, "gouttieres")).toMatchObject({ quantityMilli: 40_000 });
    expect(post({ ...b, pans: 2 }, "gouttieres")).toMatchObject({
      quantityMilli: 22_000,
      detail: "2 × 11,00 m",
    });
    expect(post({ ...b, pans: 2, sidesMm: null }, "gouttieres")).toMatchObject({
      quantityMilli: null,
      needs: "gouttieres",
    });
    // Bâtiment en L : la longueur se donne à la main.
    const angled: Building = { ...b, pans: 2, sidesMm: null, guttersMm: 27_500 };
    expect(post(angled, "gouttieres")).toMatchObject({ quantityMilli: 27_500 });
    expect(post({ ...b, pans: null }, "gouttieres")).toMatchObject({ needs: "pans" });
    expect(post({ ...angled, facadeMm: 2800 }, "murs").detail).toMatch(/, hors pignons$/);
    expect(post({ ...b, pans: 4, facadeMm: 2800 }, "murs").detail).not.toMatch(/pignons/);
    expect(buildingPosts(b, all).some((p) => p.trade === "etancheur")).toBe(false);
  });

  it("toiture-terrasse : surface entre acrotères et relevés", () => {
    const b: Building = { ...house, roof: "terrasse" };
    // 80 − 36 × 0,30 + 4 × 0,09 = 69,56 m².
    expect(post(b, "terrasse").quantityMilli).toBe(69_560);
    expect(post(b, "releves").quantityMilli).toBe(33_600);
    expect(buildingPosts(b, all).some((p) => p.trade === "couvreur")).toBe(false);
  });

  it("fouilles seulement avec leur largeur et leur profondeur", () => {
    expect(post(house, "fouilles")).toMatchObject({ quantityMilli: null, needs: "fondations" });
    expect(post({ ...house, trenchWidthMm: 500, trenchDepthMm: 800 }, "fouilles")).toMatchObject({
      kind: "volume",
      quantityMilli: 14_400,
      detail: "36,00 m × 0,50 m × 0,80 m",
    });
  });

  it("dit ce qui manque au lieu de deviner", () => {
    const b: Building = { ...house, facadeMm: null, roomMm: null };
    expect(post(b, "murs")).toMatchObject({ quantityMilli: null, needs: "hauteur" });
    expect(post(b, "doublage")).toMatchObject({ quantityMilli: null, needs: "hauteur_pieces" });
    expect(post(b, "couverture")).toMatchObject({ quantityMilli: null, needs: "toiture" });
    expect(post({ ...b, roof: "pente" }, "couverture").needs).toBe("pente");
  });

  it("ne sort que les postes des lots choisis, et rien sans contour", () => {
    expect(new Set(buildingPosts(house, ["macon"]).map((p) => p.trade))).toEqual(
      new Set(["macon"]),
    );
    expect(buildingPosts({ ...house, areaCm2: 0 }, all)).toEqual([]);
  });

  it("des ouvertures plus grandes que les murs ne donnent pas une quantité négative", () => {
    expect(post({ ...house, openingsCm2: 9_000_000 }, "murs").quantityMilli).toBeNull();
  });
});

describe("contour corrigé et valeurs proposées", () => {
  it("glisse un point sur le côté le plus proche", () => {
    const square = box(0, 0, 100, 100);
    expect(insertOnEdge(square, { x: 104, y: 50 })).toEqual([
      square[0],
      square[1],
      { x: 104, y: 50 },
      square[2],
      square[3],
    ]);
    expect(insertOnEdge(square, { x: -3, y: 50 }).at(-1)).toEqual({ x: -3, y: 50 });
    expect(insertOnEdge(square.slice(0, 2), { x: 50, y: 90 })).toHaveLength(3);
  });

  it("laisse dehors les pièces extérieures", () => {
    for (const name of ["Terrasse", "Balcon 2", "Loggia", "Piscine", "Cour"]) {
      expect(isOutdoorRoom(name)).toBe(true);
    }
    for (const name of ["Séjour", "Couloir", "Garage", "Cellier", "Court-circuit SPA"]) {
      expect(isOutdoorRoom(name)).toBe(false);
    }
  });

  it("propose étages, hauteurs et ouvertures déjà lus", () => {
    const rooms = [
      { name: "Séjour", level: "RDC", heightMm: 2500 },
      { name: "Cuisine", level: "RDC", heightMm: 2500 },
      { name: "Bain", level: "Étage 1", heightMm: 2400 },
      { name: "Terrasse", level: "Extérieur", heightMm: null },
    ];
    const levels = [
      { name: "RDC", altitudeMm: 0 },
      { name: "Étage 1", altitudeMm: 2800 },
      { name: "Égout de toit", altitudeMm: 5600 },
    ];
    expect(buildingFromReading({ rooms, windows: 8, levels })).toEqual({
      levels: 2,
      roomMm: 2500,
      openingsCm2: 120_000,
      facadeMm: 5600,
    });
    expect(buildingFromReading({ rooms: [], windows: null, levels: [] })).toEqual({
      levels: 1,
      roomMm: null,
      openingsCm2: null,
      facadeMm: null,
    });
  });
});

describe("bâtiment et DPGF", () => {
  const works = (keys: string[], b = house) =>
    buildingPosts(b, all)
      .filter((p) => keys.includes(p.key))
      .map((p) => ({
        name: p.name,
        kind: p.kind,
        quantityMilli: p.quantityMilli,
        source: "calcul" as const,
        detail: p.detail,
        trade: p.trade,
        page: 1,
        uncertain: false,
        building: true,
      }));
  const names = (trade: string, list: Parameters<typeof planTakeoff>[3]) =>
    planTakeoff([], normalizePlanCounts({}), [{ code: trade, label: trade }], list).flatMap((l) =>
      l.kind === "poste" ? [`${l.designation} ${l.quantityMilli ?? "?"}`] : [],
    );

  it("remplace ses postes d'attente, et garde les autres « à compléter »", () => {
    expect(names("macon", works(["dallage", "fondations"]))).toEqual([
      "Murs en maçonnerie ?",
      "Semelles filantes en béton armé, fouille non comprise 36000",
      "Dallage sur terre-plein 80000",
    ]);
    expect(names("macon", works(["dallage", "fondations", "murs"]))).toHaveLength(3);
    expect(names("facadier", works(["echafaudage"]))).toEqual([
      "Ravalement des façades ?",
      "Échafaudage de façade 201600",
    ]);
    // Tout mesuré, aucun poste d'attente ne reste à côté du même poste, calculé.
    const known: Building = {
      ...house,
      partitionsMm: 20_000,
      roof: "pente",
      slopeValue: 30,
      pans: 2,
      trenchWidthMm: 600,
      trenchDepthMm: 800,
    };
    for (const trade of all) {
      const b: Building = trade === "etancheur" ? { ...known, roof: "terrasse" } : known;
      expect(names(trade, works([...BUILDING_KEYS], b)).join()).not.toMatch(/\?/);
    }
  });

  it("un ouvrage écrit sur le plan retire toujours tous les postes d'attente", () => {
    const [work] = works(["dallage"]);
    expect(names("macon", work ? [{ ...work, building: false }] : [])).toEqual([
      "Dallage sur terre-plein 80000",
    ]);
  });

  it("reconnaît un ouvrage déjà au relevé, dans le même lot", () => {
    const listed = [
      { name: "Dalle béton du garage", trade: "macon" },
      { name: "Cloisons en brique", trade: "macon" },
    ];
    expect(sameBuildingWork(post(house, "dallage"), listed)?.name).toBe("Dalle béton du garage");
    expect(sameBuildingWork({ key: "cloisons", trade: "plaquiste" }, listed)).toBeNull();
  });

  it("retombe sur les cotes du plan, pas sur sa grille", () => {
    const rooms = [box(100, 100, 685, 120), box(100, 250, 150, 297)];
    const outline = outlineOfRooms(rooms, 10);
    const xs = outline?.inner.map((p) => p.x) ?? [];
    const ys = outline?.inner.map((p) => p.y) ?? [];
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([
      100, 785, 100, 547,
    ]);
    expect(xs).toContain(250);
  });
});

describe("pages du bâtiment", () => {
  const text = (points: PlanPoint[]) => points.map((p) => `${p.x},${p.y}`).join(" ");
  const names = ["Chambre 1", "Chambre 2", "Couloir", "Séjour"];
  const trace = (page: number, extra: { name: string; contour: string }[] = []) => ({
    file: 1,
    page,
    width: 1200,
    height: 1200,
    umPerPx: 10_000,
    anchors: [],
    rooms: [
      ...flat.map((points, i) => ({ name: names[i] ?? "", contour: text(points) })),
      ...extra,
    ].map((r) => ({ ...r, areaCm2: 1, perimeterMm: 1 })),
  });
  const rooms = [{ file: 1, page: 1 }];

  it("laisse dehors la terrasse, et les plans qui ne sont pas au relevé", () => {
    const terrace = { name: "Terrasse", contour: text(box(100, 920, 800, 200)) };
    const pages = buildingPages({
      traces: [trace(2), trace(1, [terrace])] as never,
      marks: [],
      rooms,
    });
    expect(pages.map((p) => [p.page, p.contours.length])).toEqual([[1, 4]]);
    expect(pages[0]?.mmPerPx).toBe(10);
    expect(Math.abs((partitionsOf(pages) ?? 0) - 19_000)).toBeLessThan(400);
  });

  it("additionne les cloisons des étages, ou ne dit rien s'il en manque un", () => {
    const both = buildingPages({
      traces: [trace(1), trace(2)] as never,
      marks: [],
      rooms: [...rooms, { file: 1, page: 2 }],
    });
    expect(Math.abs((partitionsOf(both) ?? 0) - 38_000)).toBeLessThan(800);
    const lone = { file: 1, page: 3, mmPerPx: 10, contours: [box(0, 0, 100, 100)] };
    expect(partitionsOf([...both, lone])).toBeNull();
    expect(partitionsOf([])).toBeNull();
  });

  it("prend la pièce retracée par l'artisan à la place du contour lu", () => {
    const points = box(100, 100, 380, 300);
    const [page] = buildingPages({
      traces: [trace(1)] as never,
      marks: [
        {
          key: "t",
          kind: "surface",
          name: "chambre 1",
          file: 1,
          page: 1,
          points,
          roomId: null,
          tradeCode: null,
          measure: null,
          traced: false,
        },
      ],
      rooms,
    });
    expect(page?.contours).toHaveLength(4);
    expect(page?.contours).toContain(points);
  });
});

describe("bâtiment enregistré", () => {
  it("retrouve son contour et ses postes décochés", () => {
    const contour = { file: 1, page: 2, mmPerPx: 10, points: "0,0 100,0 100,80 0,80" };
    expect(parseSavedBuilding({ ...house, contour, off: ["plancher", "autre"] })).toEqual({
      building: house,
      contour: { ...contour, points: box(0, 0, 100, 80) },
      off: ["plancher"],
    });
    expect(parseSavedBuilding({ ...house, contour: { points: "0,0" } })?.contour).toBeNull();
    expect(parseSavedBuilding({})).toBeNull();
  });

  it("se relit tel quel", () => {
    expect(parseBuilding(JSON.parse(JSON.stringify(house)))).toEqual(house);
  });

  it("écarte une valeur hors bornes sans perdre le reste", () => {
    expect(parseBuilding({ ...house, levels: 40, slopeValue: -3, openingsCm2: "x" })).toEqual({
      ...house,
      levels: 1,
      slopeValue: null,
      openingsCm2: null,
    });
    expect(parseBuilding(null)).toBeNull();
    expect(parseBuilding({ areaCm2: 0, perimeterMm: 10 })).toBeNull();
  });
});
