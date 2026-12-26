import { unzlibSync } from "fflate";
import { describe, expect, it } from "vitest";
import { writeImagePdf } from "../src/image-pdf";

const latin = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");
/** Deux octets de début et de fin d'un JPEG : le fichier ne les interprète pas. */
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);

/** Dessins des pages, une fois décompressés. */
function contents(pdf: Uint8Array): string[] {
  const text = latin(pdf);
  return [...text.matchAll(/\/FlateDecode \/Length (\d+) >>\nstream\n/g)].map((m) => {
    const start = m.index + m[0].length;
    return latin(unzlibSync(pdf.subarray(start, start + Number(m[1]))));
  });
}

describe("writeImagePdf", () => {
  const page = {
    width: 1190.55,
    height: 841.89,
    image: { bytes: jpeg, width: 2400, height: 1697 },
    texts: [{ text: "Séjour 32,40 m²", matrix: [9, 0, 0, -9, 100, 200] as const }],
  };

  it("met une image par page, au format de la page", () => {
    const text = latin(writeImagePdf([page, { ...page, texts: [] }]));
    expect(text.startsWith("%PDF-1.7")).toBe(true);
    expect(text).toContain("/Count 2");
    expect(text).toContain("/MediaBox [0 0 1190.55 841.89]");
    expect(text.match(/\/Subtype \/Image \/Width 2400 \/Height 1697/g)).toHaveLength(2);
    expect(text).toContain("/Filter /DCTDecode");
  });

  it("pose le texte à sa place, invisible", () => {
    const [first, second] = contents(writeImagePdf([page, { ...page, texts: [] }]));
    // Tr 3 : ni tracé ni rempli ; l'axe des y est retourné.
    expect(first).toContain("3 Tr");
    expect(first).toContain("9 0 0 9 100 641.89 Tm (S\\351jour 32,40 m\\262) Tj");
    expect(second).not.toContain("BT");
  });

  it("donne la place exacte de chaque objet", () => {
    const pdf = writeImagePdf([page]);
    const text = latin(pdf);
    const rows = [...text.matchAll(/^(\d{10}) 00000 n $/gm)];
    expect(rows).toHaveLength(7);
    for (const [i, row] of rows.entries()) {
      expect(text.slice(Number(row[1])).startsWith(`${i + 1} 0 obj`)).toBe(true);
    }
  });

  it("ignore un texte vide ou sans place", () => {
    const [first] = contents(
      writeImagePdf([
        {
          ...page,
          texts: [
            { text: " ", matrix: [1, 0, 0, 1, 0, 0] },
            { text: "x", matrix: [NaN, 0, 0, 1, 0, 0] },
          ],
        },
      ]),
    );
    expect(first).not.toContain("Tj");
  });
});
