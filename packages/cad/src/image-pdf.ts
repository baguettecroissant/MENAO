import { pdfFile, pdfNumber as n, pdfText } from "./pdf-file";

/** Texte d'une page : sa matrice dans la page, en points, origine en haut à gauche, y vers le bas. */
export type ImagePageText = {
  text: string;
  matrix: readonly [number, number, number, number, number, number];
};

export type ImagePage = {
  width: number;
  height: number;
  image: { bytes: Uint8Array; width: number; height: number };
  texts: readonly ImagePageText[];
};

/**
 * PDF fait d'images (F-411, ADR 0580) : chaque page est une image nette, et son texte est posé
 * par-dessus, invisible. Un gros plan d'architecte y perd son poids, pas ses cotes : la lecture
 * retrouve les mots et les nombres à leur place.
 */
export function writeImagePdf(pages: readonly ImagePage[]): Uint8Array<ArrayBuffer> {
  return pdfFile(
    pages.map((page) => {
      const out = [`q ${n(page.width)} 0 0 ${n(page.height)} 0 0 cm /I1 Do Q\n`];
      const lines = page.texts.flatMap(({ text, matrix }) => {
        if (!text.trim() || !matrix.every(Number.isFinite)) return [];
        const [a, b, c, d, e, f] = matrix;
        return `${[a, -b, c, -d, e, page.height - f].map(n).join(" ")} Tm ${pdfText(text)} Tj\n`;
      });
      if (lines.length) out.push("BT /F1 1 Tf 3 Tr\n", ...lines, "ET\n");
      return { width: page.width, height: page.height, content: out.join(""), image: page.image };
    }),
  );
}
