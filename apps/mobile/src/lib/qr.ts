import { drawBrandQr, type QrDrawing } from "@menao/core";
import { toQR } from "toqr";

/** Corrections d'erreur de `toqr` : basse (7 %) et haute (30 %). */
const LOW = 1;
const HIGH = 2;

/**
 * QR code d'une adresse, à la marque MENAO : même dessin que sur le site (ADR 0429, 0549). Avec le
 * symbole au centre, la correction d'erreur est haute ; sans lui (très petit format), le code compte
 * moins de modules, donc des modules plus gros.
 */
export function brandQr(text: string, { symbol = true }: { symbol?: boolean } = {}): QrDrawing {
  const modules = toQR(text, symbol ? HIGH : LOW);
  const side = Math.sqrt(modules.length);
  return drawBrandQr(side, (x, y) => modules[y * side + x] === 1, symbol);
}
