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
  const from: QuadCorners = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  const rows = from.flatMap(([x, y], i) => {
    const [u, v] = corners[i]!;
    return [
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v],
    ];
  });
  // Élimination de Gauss-Jordan, avec le plus grand pivot.
  for (let i = 0; i < 8; i++) {
    let pivot = i;
    for (let r = i; r < 8; r++) if (Math.abs(rows[r]![i]!) > Math.abs(rows[pivot]![i]!)) pivot = r;
    [rows[i], rows[pivot]] = [rows[pivot]!, rows[i]!];
    const head = rows[i]!;
    for (let r = 0; r < 8; r++) {
      if (r === i) continue;
      const row = rows[r]!;
      const factor = row[i]! / head[i]!;
      for (let c = i; c < 9; c++) row[c]! -= factor * head[c]!;
    }
  }
  const [a, b, c, d, e, f, g, h] = rows.map((row, i) => row[8]! / row[i]!);
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].join(",")})`;
}

/** « Coupez@13.49 l’arrivée@13.85 » : chaque mot et la seconde où il est dit. */
export const timedWords = (words: string): [string, number][] =>
  [...words.matchAll(/\s*(.+?)@([\d.]+)/g)].map((m) => [m[1]!, Number(m[2])]);
