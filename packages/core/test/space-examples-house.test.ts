import { describe, expect, it } from "vitest";
import {
  buildingPosts,
  controlFigures,
  EXAMPLE_HOUSE_DOORS,
  EXAMPLE_HOUSE_ROOMS,
  EXAMPLE_HOUSE_SHEET,
  EXAMPLE_HOUSE_TRADES,
  EXAMPLE_HOUSE_WINDOWS,
  exampleHouseBuilding,
  exampleHouseChoices,
  exampleHouseDpgf,
  exampleHouseLines,
  exampleHouseMeasures,
  exampleHouseRooms,
  exampleHouseTender,
  exampleHouseWorks,
  markPoints,
  measureMark,
  outlineOfRooms,
  planControl,
  savedBuildingRow,
  withExampleFinishes,
} from "../src/index";

const drawn = exampleHouseBuilding("");
const quantity = (lines: { designation: string; quantity_milli: number | null }[], start: string) =>
  lines.find((l) => l.designation.startsWith(start))?.quantity_milli;

describe("maison d'exemple (F-436)", () => {
  it("le contour enregistré est celui que MENAO propose d'après les pièces", () => {
    const [trace] = exampleHouseTender().plan_traces;
    const mmPerPx = (trace?.umPerPx ?? 0) / 1000;
    const contours = (trace?.rooms ?? []).map((r) => markPoints(r.contour));
    const proposed = outlineOfRooms(contours, mmPerPx, drawn.building.wallMm);
    const { areaCm2, perimeterMm } = drawn.building;
    expect(measureMark("surface", proposed?.outer ?? [], mmPerPx)).toMatchObject({
      areaCm2,
      perimeterMm,
    });
    expect(measureMark("surface", drawn.contour?.points ?? [], mmPerPx)).toMatchObject({
      areaCm2,
      perimeterMm,
    });
  });

  it("tout tient dans la planche", () => {
    const { inside, origin, pxPerCm, width, height, wall } = EXAMPLE_HOUSE_SHEET;
    expect(origin.x + (inside.width + wall) * pxPerCm).toBeLessThan(width);
    expect(origin.y + (inside.height + wall) * pxPerCm).toBeLessThan(height);
    for (const [x, y] of EXAMPLE_HOUSE_ROOMS.flatMap((r) => r.points)) {
      expect(x >= 0 && x <= inside.width && y >= 0 && y <= inside.height).toBe(true);
    }
    expect(EXAMPLE_HOUSE_DOORS.filter((d) => !d.entrance)).toHaveLength(6);
    expect(EXAMPLE_HOUSE_WINDOWS).toHaveLength(6);
  });

  it("le DPGF suit le chantier : tous les postes mesurés et chiffrés", () => {
    const lines = exampleHouseLines(drawn);
    const posts = lines.filter((l) => l.kind === "poste");
    expect(posts).toHaveLength(14);
    expect(posts.every((l) => l.quantity_milli && l.unit_price_ht_cents)).toBe(true);
    expect(posts.filter((l) => l.code?.startsWith("2.")).map((l) => l.designation)).toEqual([
      "Semelles filantes en béton armé, fouille non comprise",
      "Dallage sur terre-plein",
      "Murs extérieurs en blocs béton de 20 cm",
      "Chape",
    ]);
    expect(quantity(lines, "Murs")).toBe(112_880);
    expect(quantity(lines, "Couverture")).toBe(128_100);
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  });

  it("un bâtiment changé tient dans l'adresse et recalcule le DPGF", () => {
    expect(exampleHouseChoices(savedBuildingRow(drawn))).toBe("");
    const steep = {
      ...drawn,
      building: { ...drawn.building, slopeValue: 45.5, facadeMm: 3000 },
      off: ["echafaudage" as const],
    };
    const text = exampleHouseChoices(savedBuildingRow(steep));
    expect(text).toMatch(/^[\w.,~-]+$/);
    expect(exampleHouseBuilding(text)).toEqual(steep);
    const lines = exampleHouseLines(exampleHouseBuilding(text));
    expect(quantity(lines, "Couverture")).toBeGreaterThan(128_100);
    expect(quantity(lines, "Échafaudage")).toBeUndefined();
  });

  it("un contour sans côtés simples ni toiture se garde aussi", () => {
    const shape = {
      building: { ...drawn.building, sidesMm: null, roof: null, slopeValue: null, pans: null },
      contour: null,
      off: [],
    };
    expect(exampleHouseBuilding(exampleHouseChoices(savedBuildingRow(shape)))).toEqual(shape);
  });

  it("une adresse illisible rend le bâtiment du plan", () => {
    for (const text of [null, "p11000", "_".repeat(18), "a_b_c", "9".repeat(900)]) {
      expect(exampleHouseBuilding(text)).toEqual(drawn);
    }
    expect(exampleHouseChoices(null)).toBe("");
    expect(exampleHouseChoices({ building: 1 })).toBe("");
  });

  it("les postes gardés sont ceux du bâtiment, dans les lots du dossier", () => {
    const works = exampleHouseWorks(drawn);
    const trades = EXAMPLE_HOUSE_TRADES.map((t) => t.code);
    expect(works.map((w) => w.building)).toEqual(
      buildingPosts(drawn.building, trades).map((p) => p.key),
    );
    expect(works.every((w) => trades.some((t) => t === w.trade_code))).toBe(true);
  });

  it("le contrôle trouve les oublis de l'architecte", () => {
    const { lines } = exampleHouseDpgf();
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    const control = planControl({
      ...exampleHouseMeasures(),
      lines: lines
        .filter((l) => l.kind === "poste")
        .map((l) => ({
          id: l.id,
          code: l.code,
          lot: l.lot,
          designation: l.designation,
          unitLabel: l.unit_label,
          quantityMilli: l.architect_quantity_milli,
          unitPriceHtCents: l.unit_price_ht_cents,
        })),
    });
    const by = (status: string) =>
      control.rows
        .filter((r) => r.status === status)
        .map((r) => r.kind)
        .sort();
    expect(by("manque")).toEqual(["charpente", "couverture", "murs_exterieurs"]);
    expect(by("vide")).toEqual(["doublages", "facades"]);
    expect(by("absent")).toEqual(["gouttieres"]);
    expect(by("trop")).toEqual([]);
    // Le faux plafond : rien sur le plan ne dit quelles pièces en ont un.
    expect(control.unchecked).toBe(1);
    expect(controlFigures(control).missingHtCents).toBeGreaterThan(200_000);
  });

  it("un revêtement de la maison ne touche pas aux choix de l'adresse", () => {
    const [room] = exampleHouseRooms();
    if (!room) throw new Error("pièce attendue");
    const text = exampleHouseChoices(savedBuildingRow({ ...drawn, off: ["echafaudage"] }));
    expect(
      withExampleFinishes(text, [
        { id: room.id, floor: "aucun", walls: "aucun", ceiling: "aucun", tileHeightMm: null },
      ]),
    ).toBe(text);
    expect(text).not.toBe("");
  });
});
