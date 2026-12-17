import type { PreviewPage } from "@menao/documents/preview";

/**
 * Aperçu fidèle du devis (lot 116, F-307) : les tracés enregistrés par `previewQuote` (points du
 * PDF, origine en bas à gauche) traduits en formes SVG (origine en haut à gauche), sans composant
 * ni pdf-lib (testé seul). Mêmes positions et tailles que le PDF : seule la police peut différer
 * quand le téléphone n'a pas Helvetica.
 */
export type SvgShape =
  | {
      kind: "text";
      key: string;
      text: string;
      x: number;
      y: number;
      fontSize: number;
      bold: boolean;
      fill: string;
      opacity?: number;
      /** Rotation SVG (sens horaire) autour du point d'écriture. */
      transform?: string;
    }
  | {
      kind: "rect";
      key: string;
      x: number;
      y: number;
      width: number;
      height: number;
      fill: string;
      stroke?: string;
      strokeWidth?: number;
    }
  | {
      kind: "line";
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      strokeWidth: number;
    }
  | { kind: "image"; key: string; x: number; y: number; width: number; height: number };

/** Formes d'une page, dans l'ordre du dessin du PDF. */
export function svgShapes(page: PreviewPage): SvgShape[] {
  const h = page.height;
  return page.ops.map((op, i): SvgShape => {
    const key = `${op.kind}-${i}`;
    switch (op.kind) {
      case "text": {
        const y = h - op.y;
        return {
          kind: "text",
          key,
          text: op.text,
          x: op.x,
          y,
          fontSize: op.size,
          bold: op.bold,
          fill: op.color,
          ...(op.opacity !== undefined ? { opacity: op.opacity } : {}),
          // Le PDF tourne dans le sens trigonométrique, le SVG dans le sens horaire.
          ...(op.rotate ? { transform: `rotate(${-op.rotate} ${op.x} ${y})` } : {}),
        };
      }
      case "rect": {
        // Hauteur négative possible dans le PDF : rectangle ramené à des dimensions positives.
        const bottom = Math.min(op.y, op.y + op.height);
        const height = Math.abs(op.height);
        const left = Math.min(op.x, op.x + op.width);
        return {
          kind: "rect",
          key,
          x: left,
          y: h - (bottom + height),
          width: Math.abs(op.width),
          height,
          fill: op.fill ?? "none",
          ...(op.stroke ? { stroke: op.stroke, strokeWidth: op.strokeWidth ?? 1 } : {}),
        };
      }
      case "line":
        return {
          kind: "line",
          key,
          x1: op.x1,
          y1: h - op.y1,
          x2: op.x2,
          y2: h - op.y2,
          stroke: op.color,
          strokeWidth: op.width,
        };
      case "image":
        return {
          kind: "image",
          key,
          x: op.x,
          y: h - (op.y + op.height),
          width: op.width,
          height: op.height,
        };
    }
  });
}

/** Page affichée à `width` points d'écran : hauteur au même format (A4). */
export function pageHeightFor(page: Pick<PreviewPage, "width" | "height">, width: number): number {
  return (width * page.height) / page.width;
}

/**
 * Page visible pendant le défilement de l'aperçu plein écran (1 à `total`) : celle qui occupe le
 * milieu de l'écran, zoom compris.
 */
export function visiblePage(input: {
  offsetY: number;
  viewport: number;
  zoom: number;
  pageHeight: number;
  gap: number;
  total: number;
}): number {
  const { offsetY, viewport, zoom, pageHeight, gap, total } = input;
  if (total <= 1 || pageHeight <= 0) return 1;
  const middle = (offsetY + viewport / 2) / (zoom > 0 ? zoom : 1);
  const index = Math.floor(middle / (pageHeight + gap));
  return Math.min(Math.max(index + 1, 1), total);
}
