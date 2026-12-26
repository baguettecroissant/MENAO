import { CAD_MAX_CONTOUR_POINTS, CAD_SHEET_MARK, cadTraces, readCadSheet } from "@menao/core";
import { describe, expect, it } from "vitest";

import { cadToPdf } from "../src/convert";
import { signedArea } from "../src/geometry";
import { roomLabels, roomName, writtenArea } from "../src/labels";
import { pdfText } from "../src/pdf-file";
import { readCad } from "../src/read";
import { symbolKind } from "../src/symbols";
import type { CadShape } from "../src/types";
import { cadViews } from "../src/views";
import { ACadVersion, Drawing, flat } from "./drawing";
import { house, levels, offices } from "./plans";

/** Surface en m² et périmètre en mm de chaque pièce ; les homonymes se suivent. */
function measure(bytes: Uint8Array) {
  const views = cadViews(readCad(bytes));
  const rooms: Record<string, [number, number][]> = {};
  for (const r of views.rooms) {
    (rooms[r.name] ??= []).push([
      Math.round(r.areaMm2 / 1e4) / 100,
      Math.round(r.perimeterMm / 10) * 10,
    ]);
  }
  return { ...views, rooms };
}

const FLAT = {
  SÉJOUR: [[29.4, 21800]],
  CUISINE: [[13.65, 14800]],
  "CHAMBRE 1": [[17.16, 16600]],
  "CHAMBRE 2": [[18, 18000]],
};

describe("mesure des pièces", () => {
  const { AC1015, AC1018, AC1021, AC1024, AC1027, AC1032 } = ACadVersion;
  it.each([AC1015, AC1018, AC1021, AC1024, AC1027, AC1032])(
    "lit chaque format DWG depuis AutoCAD 2000 (%s)",
    (version) => {
      expect(measure(flat({ version }).dwg()).rooms).toEqual(FLAT);
    },
  );

  it("ne se laisse pas tirer par une surface écrite fausse", () => {
    const d = flat({ areas: false });
    d.text(2200, 2250, "31,00 m²");
    d.text(7600, 5650, "17,16 m²");
    const found = measure(d.dwg());
    expect(found.rooms).toEqual(FLAT);
  });

  it("lit un DXF", () => {
    expect(measure(flat().dxf()).rooms).toEqual(FLAT);
  });

  it.each([
    ["millimètres", 1],
    ["centimètres", 0.1],
    ["mètres", 0.001],
  ])("reconnaît un dessin en %s", (_, k) => {
    const found = measure(flat({ k }).dwg());
    expect(found.unit).toBeCloseTo(1 / k, 6);
    expect(found.rooms).toEqual(FLAT);
    // Sans surface écrite pour vérifier.
    expect(measure(flat({ k, areas: false }).dwg()).rooms).toEqual(FLAT);
  });

  it("mesure un plan tourné, loin de l'origine", () => {
    const { rooms } = measure(flat({ move: { x: 1e6, y: 6.3e6, angle: 0.3 } }).dwg());
    for (const [name, [expected]] of Object.entries(FLAT)) {
      expect(rooms[name]?.[0]?.[0]).toBeCloseTo(expected?.[0] ?? 0, 1);
      expect(Math.abs((rooms[name]?.[0]?.[1] ?? 0) - (expected?.[1] ?? 0))).toBeLessThan(60);
    }
  });

  it("suit un séjour en L, une cuisine sans porte et un WC sans surface écrite", () => {
    expect(measure(house().dwg()).rooms).toEqual({
      SEJOUR: [[69.82, 42000]],
      CUISINE: [[19.6, 17800]],
      "CHAMBRE 1": [[15, 16000]],
      WC: [[1.6, 5200]],
    });
  });

  it("mesure sans calques, quand tout est dessiné sur le calque 0", () => {
    expect(measure(house(true).dwg()).rooms).toMatchObject({
      SEJOUR: [[69.82, 42000]],
      CUISINE: [[19.6, 17800]],
      WC: [[1.6, 5200]],
    });
  });

  it("lit les étiquettes en blocs et distingue deux pièces du même nom", () => {
    expect(measure(offices().dwg()).rooms).toEqual({
      "BUREAU 1": [[29.4, 21800]],
      "BUREAU 2": [[28.91, 21600]],
      "BUREAU 3": [[28.91, 21600]],
      "BUREAU 4": [[28.91, 21600]],
      WC: [
        [14.7, 15800],
        [14.21, 15600],
      ],
      "SALLE DE REUNION": [[87.71, 45600]],
      CIRCULATION: [[48, 52000]],
    });
  });

  it("ne donne rien plutôt qu'une mesure fausse", () => {
    // Pièce ouverte sur l'extérieur : aucun contour.
    const open = new Drawing();
    open.line(0, 0, 5000, 0, "MURS");
    open.line(0, 0, 0, 4000, "MURS");
    open.text(2000, 2000, "SÉJOUR\\P20,00 m²");
    expect(measure(open.dwg()).rooms).toEqual({});
    // Surface écrite sans rapport avec le dessin.
    const wrong = new Drawing();
    wrong.wall(0, 0, 5000, 4000);
    wrong.text(2000, 2000, "SÉJOUR\\P31,00 m²");
    expect(measure(wrong.dwg()).rooms).toEqual({});
  });
});

describe("pages", () => {
  it("met chaque niveau sur sa page, à une échelle usuelle", () => {
    const { pages } = measure(levels().dwg());
    expect(pages.map((p) => [p.title, p.scaleLabel, p.rooms.map((r) => r.room.name)])).toEqual([
      ["PLAN RDC", "1/20", ["CUISINE", "CHAMBRE 1", "CHAMBRE 2", "SÉJOUR"]],
      ["PLAN R+1", "1/20", ["CHAMBRE 3", "SALLE DE BAINS"]],
    ]);
  });

  it("reprend la présentation de l'architecte et ses échelles", () => {
    const d = levels();
    d.sheet([
      { at: [150, 150], size: [260, 240], look: [5000, 4000], scale: 50 },
      { at: [350, 200], size: [120, 80], look: [19000, 2500], scale: 100 },
    ]);
    const { pages } = measure(d.dwg());
    expect(pages).toHaveLength(1);
    const page = pages[0];
    // Échelle de la vue qui porte le plus de pièces : 1/50.
    expect(page?.mmPerPt).toBeCloseTo((50 * 25.4) / 72, 4);
    expect(page?.rooms).toHaveLength(6);
    const k = page?.mmPerPt ?? 0;
    const area = (name: string) =>
      Math.abs(signedArea(page?.rooms.find((r) => r.room.name === name)?.contour ?? [])) * k * k;
    expect(area("SÉJOUR") / 1e6).toBeCloseTo(29.4, 2);
    expect((area("CHAMBRE 3") * 4) / 1e6).toBeCloseTo(15, 2);
  });
});

describe("PDF et fiche jointe", () => {
  const { pdf, sheet, rooms, pages } = cadToPdf(levels().dwg(), "Villa été.dwg");

  it("écrit un PDF complet, la fiche au début", () => {
    const text = new TextDecoder("latin1").decode(pdf);
    expect(text.startsWith("%PDF-1.7")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text.indexOf(CAD_SHEET_MARK)).toBeLessThan(200);
    // La table des objets pointe sur les bons octets.
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    const rows = text.slice(xref).split("\n").slice(3);
    for (let id = 1; id < 5 + 2 * pages; id++) {
      const at = Number(rows[id - 1]?.slice(0, 10));
      expect(text.slice(at, at + 12)).toContain(`${id} 0 obj`);
    }
  });

  it("se relit à l'identique côté serveur", () => {
    const read = readCadSheet(pdf);
    expect(read).toEqual(sheet);
    expect(read?.pages).toHaveLength(2);
    expect(rooms).toBe(6);
    expect(read?.blocks).toContainEqual({ name: "PC_16A", count: 5 });
    expect(readCadSheet(new TextEncoder().encode("%PDF-1.7\nun autre PDF"))).toBeNull();
  });

  it("place les pièces dans l'image de leur page", () => {
    const images = sheet.pages.map((p) => ({
      file: 2,
      page: p.page,
      width: Math.round(p.width * 1.5),
      height: Math.round(p.height * 1.5),
    }));
    const traces = cadTraces(sheet, 2, images);
    expect(traces.map((t) => [t.file, t.page, t.origin, t.rooms.length])).toEqual([
      [2, 1, "dwg", 4],
      [2, 2, "dwg", 2],
    ]);
    const living = traces[0]?.rooms.find((r) => r.name === "SÉJOUR");
    expect(living).toMatchObject({ areaCm2: 294_000, perimeterMm: 21_800 });
    // Le contour, à l'échelle de l'image, redonne la surface.
    const contour = (living?.contour ?? "").split(" ").map((p) => {
      const [x = 0, y = 0] = p.split(",").map(Number);
      return { x, y };
    });
    expect(contour.length).toBeLessThanOrEqual(CAD_MAX_CONTOUR_POINTS);
    const mmPerPx = (traces[0]?.umPerPx ?? 0) / 1000;
    expect((Math.abs(signedArea(contour)) * mmPerPx ** 2) / 1e6).toBeCloseTo(29.4, 1);
  });

  it("protège les textes", () => {
    expect(pdfText("Ø 12 (été) \\ €")).toBe("(\\330 12 \\(\\351t\\351\\) \\\\ \\200)");
    expect(pdfText("→ ŝ")).toBe("(? s)");
  });
});

describe("fichiers refusés", () => {
  const code = (bytes: Uint8Array) => {
    try {
      readCad(bytes);
      return "lu";
    } catch (error) {
      return (error as { code?: string }).code;
    }
  };
  it("dit pourquoi", () => {
    const text = (s: string) => new TextEncoder().encode(s);
    expect(code(text("AC1009 vieux dessin"))).toBe("version");
    expect(code(text("AC1032 fichier abîmé"))).toBe("unreadable");
    expect(code(text("ceci n'est pas un plan"))).toMatch(/unreadable|empty/);
    expect(code(new Drawing().dwg())).toBe("empty");
  });
});

describe("noms et surfaces écrits", () => {
  it.each([
    ["S = 29.40 m2", 29.4],
    ["Surf : 12,5 m²", 12.5],
    ["S : 14.20", 14.2],
    ["HSP 2.50 m", null],
    ["120 x 215", null],
  ])("%s", (text, m2) => expect(writtenArea(text)).toBe(m2));

  it.each([
    ["Séjour / Cuisine 42,10 m²", "Séjour / Cuisine"],
    ["01 - CHAMBRE PARENTS", "01 - CHAMBRE PARENTS"],
    ["Plan du séjour", null],
    ["BA13 hydrofuge", null],
  ])("%s", (text, name) => expect(roomName(text)).toBe(name));

  it("rapproche un nom de la surface écrite juste à côté", () => {
    const text = (line: string, y: number): CadShape => ({
      kind: "text",
      lines: [line],
      at: { x: 0, y },
      alignX: 0,
      alignY: "base",
      height: 200,
      angle: 0,
      stretch: 1,
      layer: "0",
      chain: [],
      color: [0, 0, 0],
      soft: false,
      block: "",
    });
    const labels = roomLabels([text("BUREAU", 0), text("11,20 m²", -300), text("99,00 m²", -9000)]);
    expect(labels).toMatchObject([{ name: "BUREAU", writtenM2: 11.2 }]);
  });
});

describe("symboles posés en blocs", () => {
  it.each([
    ["PC_16A", "0", "prise"],
    ["Prise 2P+T", "0", "prise"],
    ["PriseDouble", "MOBILIER", "prise"],
    ["PC", "ELEC-CFO", "prise"],
    ["PC", "MOBILIER", null],
    ["PC 32A", "0", "prise_specialisee"],
    ["Prise lave-linge", "0", "prise_specialisee"],
    ["PRISE_RJ45", "0", "prise_rj45_tv"],
    ["Prise TV", "0", "prise_rj45_tv"],
    ["INTER VR", "0", "commande_volet"],
    ["Interrupteur va-et-vient", "0", "interrupteur"],
    ["SA", "Electricité", "interrupteur"],
    ["SA", "TEXTE", null],
    ["Spot LED", "0", "spot"],
    ["DCL plafond", "0", "point_lumineux"],
    ["Tableau électrique", "0", "tableau"],
    ["Tableau", "MOBILIER", null],
    ["DAAF", "0", "detecteur"],
    ["Prise d'eau", "PLOMBERIE", null],
    ["LEGENDE PRISES", "ELEC", null],
    ["WC suspendu", "SANITAIRE", "wc"],
    ["Meuble vasque 80", "0", "lavabo"],
    ["PORTE_80", "MENUISERIES", "porte"],
    ["Porte-fenêtre 140", "0", "fenetre"],
    ["Porte serviettes", "0", null],
    ["E-14", "ELEC", null],
  ])("« %s » sur le calque « %s » : %s", (block, layer, kind) => {
    expect(symbolKind(block, layer)).toBe(kind);
  });

  const placed = (d: Drawing) => {
    const sheet = readCadSheet(cadToPdf(d.dwg(), "Plan.dwg").pdf);
    return sheet?.pages.flatMap((p) => p.symbols) ?? [];
  };
  const count = (d: Drawing) =>
    Object.fromEntries(placed(d).map((s) => [`${s.type} ${s.block}`, s.at.split(" ").length]));

  it("compte les prises et les portes du dessin, à leur place", () => {
    const d = flat();
    expect(count(d)).toEqual({ "prise PC_16A": 5, "porte PORTE_80": 3 });
    const { pdf, sheet } = cadToPdf(d.dwg(), "Plan.dwg");
    expect(readCadSheet(pdf)).toEqual(sheet);
    // Prise posée à (300, 60) : dans le contour du séjour, au 1/50 ou à l'échelle de la page.
    const [page] = sheet.pages;
    const first = page?.symbols
      .find((s) => s.type === "prise")
      ?.at.split(" ")[0]
      ?.split(",");
    const corner = page?.rooms.find((r) => r.name === "SÉJOUR")?.contour.split(" ") ?? [];
    const xs = corner.map((p) => Number(p.split(",")[0]));
    const ys = corner.map((p) => Number(p.split(",")[1]));
    const mm = page?.mmPerPt ?? 0;
    expect((Number(first?.[1]) - Math.min(...xs)) * mm).toBeCloseTo(300, -1);
    expect((Math.max(...ys) - Number(first?.[2])) * mm).toBeCloseTo(60, -1);
  });

  it("joint un bloc au nom muet posé plusieurs fois, jamais la légende", () => {
    const d = flat();
    d.circleBlock(
      "E-14",
      [
        [1000, 1000],
        [2000, 1000],
      ],
      "ELEC",
    );
    d.circleBlock("SEUL", [[3000, 1000]], "ELEC");
    // Légende dessinée à 3 m du plan, dans la même vue.
    d.line(10200, 100, 13500, 100, "CADRE");
    d.circleBlock("PC_16A", [[13200, 400]], "ELEC");
    expect(count(d)).toEqual({ "prise PC_16A": 5, "porte PORTE_80": 3, "null E-14": 2 });
  });
});
