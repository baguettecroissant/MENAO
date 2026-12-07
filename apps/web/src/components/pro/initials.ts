/** Pastilles d'initiales des clients (lot 103, F-247) : avis et messages de la secrétaire. */

/** Couleurs des pastilles d'initiales, choisies d'après le nom (toujours la même pour un client). */
export const INITIAL_TONES = [
  { fg: "#be185d", bg: "#fce7f3" },
  { fg: "var(--color-primary-strong)", bg: "#e0e7ff" },
  { fg: "#0f766e", bg: "#ccfbf1" },
  { fg: "#b45309", bg: "#fdf0c8" },
  { fg: "#6d28d9", bg: "#efe8ff" },
] as const;
export const initialsOf = (name: string) =>
  name
    .split(/[\s.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
export const toneOf = (name: string) =>
  INITIAL_TONES[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % INITIAL_TONES.length]!;
