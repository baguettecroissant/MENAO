/** Calculs des démonstrations de la page du logiciel seul (F-518) : surfaces du plan, total dicté, écran posé en perspective. */

export type SoftwareDemoLine = { quantity: number; cents: number };

/** Une ligne en centimes entiers. */
export const demoLineCents = ({ quantity, cents }: SoftwareDemoLine) =>
  Math.round(quantity * cents);

export const demoLinesCents = (lines: readonly SoftwareDemoLine[]) =>
  lines.reduce((total, line) => total + demoLineCents(line), 0);

/** Une pièce du plan, en centimètres ; `openings` : portes et fenêtres, en centimètres carrés. */
export type DemoRoom = { width: number; depth: number; openings: number };

const CEILING_HEIGHT = 250;
/** Centimètres carrés en mètres carrés, au dixième. */
const squareMetres = (squareCentimetres: number) => Math.round(squareCentimetres / 1000) / 10;

export const demoFloorArea = ({ width, depth }: DemoRoom) => squareMetres(width * depth);

/** Ce que les pièces choisies demandent : murs (ouvertures déduites) et sol, en mètres carrés. */
export function measureDemoRooms(rooms: readonly DemoRoom[]): { walls: number; floor: number } {
  let walls = 0;
  let floor = 0;
  for (const room of rooms) {
    walls += 2 * (room.width + room.depth) * CEILING_HEIGHT - room.openings;
    floor += room.width * room.depth;
  }
  return { walls: squareMetres(walls), floor: squareMetres(floor) };
}

export type QuadPoint = readonly [number, number];
export type QuadCorners = readonly [QuadPoint, QuadPoint, QuadPoint, QuadPoint];

/**
 * `matrix3d` qui pose un rectangle (origine en haut à gauche) sur quatre coins donnés dans l'ordre
 * des aiguilles d'une montre : l'écran du téléphone photographié.
 */
export function quadTransform(width: number, height: number, corners: QuadCorners): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const det = (x1 - x2) * (y3 - y2) - (x3 - x2) * (y1 - y2);
  const g = (sx * (y3 - y2) - (x3 - x2) * sy) / det;
  const h = ((x1 - x2) * sy - sx * (y1 - y2)) / det;
  const across = [x1 - x0 + g * x1, y1 - y0 + g * y1, 0, g].map((v) => v / width);
  const down = [x3 - x0 + h * x3, y3 - y0 + h * y3, 0, h].map((v) => v / height);
  return `matrix3d(${[...across, ...down, 0, 0, 1, 0, x0, y0, 0, 1].join(",")})`;
}

/** « Coupez@13.49 l’arrivée@13.85 » : chaque mot et la seconde où il est dit. */
export const timedWords = (words: string): [string, number][] =>
  [...words.matchAll(/\s*(.+?)@([\d.]+)/g)].map((m) => [m[1] ?? "", Number(m[2])]);
