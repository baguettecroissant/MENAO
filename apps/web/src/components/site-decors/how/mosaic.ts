/** Taille d'un carreau, en part du plus grand côté de la scène. */
const TILE = 1 / 17;
/** Part de l'avancée pendant laquelle un carreau se pose. */
const LAY = 0.14;

/** Hasard stable d'un carreau, entre 0 et 1 : la pose est la même à chaque passage. */
const chance = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/**
 * Découpe d'une photo posée carreau par carreau, depuis le point `from` (parts de la scène) : le
 * contour des carreaux déjà posés à l'avancée `p`, pour `clip-path`.
 */
export function mosaic(
  p: number,
  [width, height]: readonly [number, number],
  from: readonly [number, number],
): string {
  if (p <= 0) return "inset(50%)";
  if (p >= 1) return "none";
  const size = Math.max(width, height) * TILE;
  const [ox, oy] = [from[0] * width, from[1] * height];
  const far = Math.hypot(Math.max(ox, width - ox), Math.max(oy, height - oy));
  let path = "";
  for (let i = 0; i * size < width; i++)
    for (let j = 0; j * size < height; j++) {
      const away = Math.hypot((i + 0.5) * size - ox, (j + 0.5) * size - oy) / far;
      const start = (away * 0.82 + chance(i, j) * 0.18) * (1 - LAY);
      const laid = Math.min(1, (p - start) / LAY);
      if (laid <= 0) continue;
      // Un demi-pixel de recouvrement : aucun joint ne reste entre deux carreaux posés.
      const half = (size / 2) * (0.35 + 0.65 * laid) + (laid === 1 ? 0.5 : 0);
      const [x, y] = [(i + 0.5) * size, (j + 0.5) * size];
      path += `M${(x - half).toFixed(1)} ${(y - half).toFixed(1)}h${(half * 2).toFixed(1)}v${(half * 2).toFixed(1)}h${(-half * 2).toFixed(1)}z`;
    }
  return path ? `path("${path}")` : "inset(50%)";
}
