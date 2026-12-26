import { describe, expect, it } from "vitest";
import { findRooms, type MeasuredRoom, measureRooms } from "../src/plan-chat-rooms";

const room = (
  name: string,
  level: string | null,
  area: number | null,
  perimeter: number | null,
  height: number | null = 2.5,
  estimated = false,
): MeasuredRoom => ({
  name,
  level,
  areaCm2: area === null ? null : Math.round(area * 10_000),
  perimeterMm: perimeter === null ? null : Math.round(perimeter * 1000),
  heightMm: height === null ? null : Math.round(height * 1000),
  estimated,
});
const ROOMS = [
  room("Séjour-cuisine", "RDC", 45.14, 27),
  room("WC", "RDC", 1.65, 5.2),
  room("Chambre 1", "Étage", 12, 14),
  room("Chambre 2", "Étage", 10.5, 13, 2.5, true),
  room("Salle de bains", "Étage", 5.4, 9.6),
];
const all = { names: [], level: null, heightMm: null, windows: null };

describe("findRooms", () => {
  const names = (asked: string[], level: string | null = null) =>
    findRooms(ROOMS, asked, level).rooms.map((r) => r.name);

  it("retrouve la pièce exacte, puis toutes celles d'un nom commun", () => {
    expect(names(["chambre 1"])).toEqual(["Chambre 1"]);
    expect(names(["toutes les chambres"])).toEqual(["Chambre 1", "Chambre 2"]);
    expect(names(["Chambres"])).toEqual(["Chambre 1", "Chambre 2"]);
    expect(names(["SDB"])).toEqual(["Salle de bains"]);
    expect(names(["séjour"])).toEqual(["Séjour-cuisine"]);
  });

  it("s'arrête au niveau demandé et dit ce qui manque", () => {
    expect(names([], "étage")).toEqual(["Chambre 1", "Chambre 2", "Salle de bains"]);
    expect(findRooms(ROOMS, ["garage", "WC"], "RDC")).toMatchObject({ unknown: ["garage"] });
    expect(findRooms(ROOMS, [], "Sous-sol")).toEqual({ rooms: [], unknown: ["Sous-sol"] });
  });
});

describe("measureRooms", () => {
  it("additionne sols, murs, plinthes et volumes de tout le relevé", () => {
    const r = measureRooms(ROOMS, { ...all, windows: 4 });
    // Périmètres 68,8 × 2,5 = 172 m² ; cinq portes de 1,6932 m² ; quatre fenêtres de 1,5 m².
    expect(r.totaux).toEqual({
      sol_m2: 74.69,
      perimetre_ml: 68.8,
      murs_bruts_m2: 172,
      murs_m2: 163.53,
      murs_sans_fenetres_m2: 157.53,
      plinthes_ml: 64.65,
      volume_m3: 186.73,
    });
    expect(r.manque).toEqual([]);
    expect(r.pieces.filter((p) => p.estime).map((p) => p.nom)).toEqual(["Chambre 2"]);
  });

  it("une partie des pièces : les fenêtres de la maison ne se déduisent pas", () => {
    const r = measureRooms(ROOMS, { ...all, names: ["chambres"], windows: 4 });
    expect(r.totaux).toMatchObject({ sol_m2: 22.5, murs_bruts_m2: 67.5, murs_m2: 64.11 });
    expect(r.totaux.murs_sans_fenetres_m2).toBeNull();
  });

  it("une hauteur donnée remplace celle du relevé ; une mesure absente est dite", () => {
    const rooms = [room("Bureau", null, 10, 13, null), room("Local", null, 6, null, null)];
    expect(measureRooms(rooms, all)).toMatchObject({
      totaux: { sol_m2: 16, murs_m2: null, plinthes_ml: 12.17 },
      manque: ["Bureau : hauteur", "Local : périmètre, hauteur"],
    });
    expect(measureRooms(rooms, { ...all, heightMm: 2700 })).toMatchObject({
      totaux: { murs_bruts_m2: 35.1, volume_m3: 43.2 },
      manque: ["Local : périmètre"],
    });
  });
});
