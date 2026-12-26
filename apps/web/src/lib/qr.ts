import { drawBrandQr, type QrDrawing } from "@menao/core";
import { encode } from "uqr";

/** QR code à la marque (ADR 0429) : dessin de `packages/core`, le même que dans l'application. */
export type QrData = QrDrawing & {
  /**
   * Version dense pour les très petits formats (12 mm sur une carte de visite) : moins de modules,
   * donc des modules plus gros, sans symbole au centre.
   */
  compact?: QrDrawing;
};

/**
 * QR code d'une adresse. Correction d'erreur haute (30 %) : le carré central masque moins de 6 %
 * du code, la marge reste large pour un code imprimé, plié ou sali. Calcul pur, sans script côté
 * page quand il est fait sur le serveur.
 */
export function qrSvg(text: string, options: { withCompact?: boolean } = {}): QrData {
  const full = build(text, true);
  return options.withCompact ? { ...full, compact: build(text, false) } : full;
}

function build(text: string, withSymbol: boolean): QrDrawing {
  const { data, size } = encode(text, { ecc: withSymbol ? "H" : "L", border: 0 });
  return drawBrandQr(size, (x, y) => data[y]?.[x] === true, withSymbol);
}
