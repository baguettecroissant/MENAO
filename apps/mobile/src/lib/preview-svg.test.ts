import { describe, expect, it } from "vitest";
import { pageHeightFor, svgShapes, visiblePage } from "./preview-svg";

const A4 = { width: 595, height: 842 };

describe("aperçu du devis en SVG", () => {
  it("retourne l'axe vertical du PDF (origine en bas) vers celui du SVG (origine en haut)", () => {
    const [text, line] = svgShapes({
      ...A4,
      ops: [
        { kind: "text", text: "DEVIS", x: 40, y: 800, size: 20, bold: true, color: "#111728" },
        { kind: "line", x1: 40, y1: 700, x2: 555, y2: 700, width: 0.5, color: "#e6e9ef" },
      ],
    });
    expect(text).toEqual({
      kind: "text",
      key: "text-0",
      text: "DEVIS",
      x: 40,
      y: 42,
      fontSize: 20,
      bold: true,
      fill: "#111728",
    });
    expect(line).toMatchObject({ y1: 142, y2: 142, stroke: "#e6e9ef", strokeWidth: 0.5 });
  });

  it("place un rectangle par son coin haut gauche, même dessiné vers le bas", () => {
    const [up, down] = svgShapes({
      ...A4,
      ops: [
        { kind: "rect", x: 40, y: 100, width: 200, height: 50, fill: "#4869f6" },
        { kind: "rect", x: 40, y: 150, width: 200, height: -50, stroke: "#d5dae3" },
      ],
    });
    expect(up).toMatchObject({ x: 40, y: 692, width: 200, height: 50, fill: "#4869f6" });
    expect(down).toMatchObject({
      x: 40,
      y: 692,
      height: 50,
      fill: "none",
      stroke: "#d5dae3",
      strokeWidth: 1,
    });
  });

  it("tourne le texte dans le sens du PDF et garde son opacité (filigrane)", () => {
    const [mark] = svgShapes({
      ...A4,
      ops: [
        {
          kind: "text",
          text: "APERÇU",
          x: 100,
          y: 300,
          size: 90,
          bold: true,
          color: "#000000",
          opacity: 0.06,
          rotate: 35,
        },
      ],
    });
    expect(mark).toMatchObject({ y: 542, opacity: 0.06, transform: "rotate(-35 100 542)" });
  });

  it("place le logo par son coin haut gauche", () => {
    const [logo] = svgShapes({
      ...A4,
      ops: [{ kind: "image", x: 40, y: 760, width: 120, height: 40 }],
    });
    expect(logo).toEqual({ kind: "image", key: "image-0", x: 40, y: 42, width: 120, height: 40 });
  });

  it("garde le format A4 à l'écran", () => {
    expect(pageHeightFor(A4, 297.5)).toBe(421);
  });

  it("donne la page au milieu de l'écran pendant le défilement", () => {
    const base = { viewport: 600, zoom: 1, pageHeight: 500, gap: 12, total: 2 };
    expect(visiblePage({ ...base, offsetY: 0 })).toBe(1);
    expect(visiblePage({ ...base, offsetY: 400 })).toBe(2);
    expect(visiblePage({ ...base, offsetY: 5000 })).toBe(2);
    expect(visiblePage({ ...base, offsetY: 400, zoom: 3 })).toBe(1);
    expect(visiblePage({ ...base, offsetY: 400, total: 1 })).toBe(1);
  });
});
