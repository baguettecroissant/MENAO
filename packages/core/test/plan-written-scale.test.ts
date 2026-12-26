import { describe, expect, it } from "vitest";
import { paperFormat, writtenScale, writtenScaleMmPerPx } from "../src/plan-written-scale";

const A1 = { width: 2384, height: 1684 };
const A3 = { width: 1191, height: 842 };

describe("writtenScale", () => {
  it.each([
    ["Échelle : 1/50", 50],
    ["Ech. 1/100ème", 100],
    ["ECHELLE 1:200", 200],
    ["Plan RDC - éch 1 / 50 e", 50],
    ["2 cm/m", 50],
    ["1cm par m", 100],
    ["0,02 m/m", 50],
    ["5mm/m", 200],
  ])("lit « %s »", (text, scale) => {
    expect(writtenScale([text])).toBe(scale);
  });

  it("recolle une échelle coupée par le PDF", () => {
    expect(writtenScale(["ECHELLE", ":", "1", "/", "50"])).toBe(50);
  });

  it("ne prend ni une date, ni une fraction, ni un indice", () => {
    for (const text of ["01/10/2026", "le 1/10/26", "11/50", "1/3 HSP", "Pente 1/12", "2.1/50"]) {
      expect(writtenScale([text]), text).toBeNull();
    }
  });

  it("se tait quand deux échelles se contredisent", () => {
    expect(writtenScale(["Plan 1/50", "Détail 1/20"])).toBeNull();
    expect(writtenScale(["Plan 1/50", "Ech. 1:50"])).toBe(50);
  });

  it("préfère celle du cartouche à une échelle citée en passant", () => {
    expect(writtenScale(["Échelle 1/50", "voir détail 1/20"])).toBe(50);
  });
});

describe("paperFormat", () => {
  it("reconnaît un format, dans les deux sens", () => {
    expect(paperFormat(A1)).toBe("A1");
    expect(paperFormat({ width: 842, height: 1191 })).toBe("A3");
    expect(paperFormat({ width: 1000, height: 1000 })).toBeNull();
  });
});

describe("writtenScaleMmPerPx", () => {
  it("donne les millimètres réels par pixel", () => {
    // A1 : 841 mm de large, au 1/50 = 42,05 m, sur une image de 2 000 px.
    expect(writtenScaleMmPerPx(["Éch. 1/50"], A1, 2000)?.mmPerPx).toBeCloseTo(21.03, 1);
  });

  it("refuse une feuille réduite : l'échelle vaut pour un autre format", () => {
    expect(writtenScaleMmPerPx(["Éch. 1/50 - Format A1"], A3, 2000)).toBeNull();
    expect(writtenScaleMmPerPx(["Éch. 1/50", "A3"], A3, 2000)?.scale).toBe(50);
  });
});
