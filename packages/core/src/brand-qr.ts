/**
 * QR code à la marque MENAO (ADR 0429, 0549) : tracé des modules, place des trois yeux et du symbole
 * central, les mêmes sur le site et dans l'application. Calcul pur, à partir de la grille rendue par
 * l'encodeur de chacun. Tout est en unités de module, marge de 4 modules comprise.
 */
export type QrDrawing = {
  size: number;
  /** Modules de données : les voisins se rejoignent, seuls les coins libres sont arrondis. */
  path: string;
  /** Coin haut-gauche de chacun des trois yeux (7 modules de côté). */
  eyes: [number, number][];
  /** Carré dégagé au centre pour le symbole MENAO (côté 0 : pas de symbole). */
  logo: { at: number; side: number };
};

const MARGIN = 4;
const RADIUS = 0.5;

/** Côté du carré central dégagé : impair, environ 22 % du côté du code. */
function symbolSide(side: number) {
  const wanted = Math.round(side * 0.22);
  return wanted % 2 === 1 ? wanted : wanted - 1;
}

/**
 * Dessin d'une grille de `side` modules. Avec le symbole, l'encodeur doit avoir pris la correction
 * d'erreur haute (30 %) : le carré central masque moins de 6 % du code.
 */
export function drawBrandQr(
  side: number,
  isDark: (x: number, y: number) => boolean,
  withSymbol: boolean,
): QrDrawing {
  const hole = withSymbol ? symbolSide(side) : 0;
  const from = (side - hole) / 2;
  const inEye = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= side - 7 && y < 7) || (x < 7 && y >= side - 7);
  const inHole = (x: number, y: number) =>
    x >= from && x < from + hole && y >= from && y < from + hole;
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < side && y < side && isDark(x, y) && !inHole(x, y);

  let path = "";
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (!on(x, y) || inEye(x, y)) continue;
      const up = on(x, y - 1);
      const down = on(x, y + 1);
      const left = on(x - 1, y);
      const right = on(x + 1, y);
      const tl = up || left ? 0 : RADIUS;
      const tr = up || right ? 0 : RADIUS;
      const br = down || right ? 0 : RADIUS;
      const bl = down || left ? 0 : RADIUS;
      const px = x + MARGIN;
      const py = y + MARGIN;
      path +=
        `M${px + tl} ${py}H${px + 1 - tr}` +
        (tr ? `a${tr} ${tr} 0 0 1 ${tr} ${tr}` : "") +
        `V${py + 1 - br}` +
        (br ? `a${br} ${br} 0 0 1 -${br} ${br}` : "") +
        `H${px + bl}` +
        (bl ? `a${bl} ${bl} 0 0 1 -${bl} -${bl}` : "") +
        `V${py + tl}` +
        (tl ? `a${tl} ${tl} 0 0 1 ${tl} -${tl}` : "") +
        "z";
    }
  }
  return {
    size: side + MARGIN * 2,
    path,
    eyes: [
      [MARGIN, MARGIN],
      [MARGIN + side - 7, MARGIN],
      [MARGIN, MARGIN + side - 7],
    ],
    logo: { at: from + MARGIN, side: hole },
  };
}
