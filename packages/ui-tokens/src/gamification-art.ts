/**
 * Dessins de la gamification (F-24, ADR 0096), décrits une seule fois et rendus par le site (SVG)
 * et par l'application (react-native-svg) : badges en hexagone à liseré métallique (maquettes
 * « Mon grade Menao »). L'ensemble de chantier, lui, est montré en photo.
 */

/** Cadre commun des badges : 100 × 100, hexagone pointe en haut. */
export const BADGE_VIEWBOX = 100;
/** Hexagone extérieur (liseré). */
export const BADGE_RING = "M50 3 93 27v46L50 97 7 73V27Z";
/** Hexagone intérieur, réduit de 20 % autour du centre. */
export const BADGE_FACE = "M50 12.4 84.4 31.6v36.8L50 87.6 15.6 68.4V31.6Z";
/** Reflet de l'hexagone intérieur, en dégradé du haut (opacité `shine`) vers le milieu (nulle). */
export const BADGE_SHINE = "M50 12.4 84.4 31.6V50H15.6V31.6Z";

export type BadgeStyle = {
  /** Dégradé du liseré, du haut vers le bas. */
  ring: readonly [string, string];
  /** Dégradé de l'hexagone intérieur, du haut vers le bas. */
  face: readonly [string, string];
  /** Trait de l'icône, et son remplissage translucide (effet de volume). */
  icon: string;
  iconFill: string;
  /** Opacité du reflet en haut de l'hexagone intérieur. */
  shine: number;
};

/**
 * Teintes des badges : bleu à liseré argenté une fois obtenu (maquettes), or pour « Main d'or »,
 * gris tant qu'il est à obtenir.
 */
export const BADGE_STYLES = {
  obtenu: {
    ring: ["#f4f6fc", "#a9b6dc"],
    face: ["#6f8cfb", "#3451d1"],
    icon: "#ffffff",
    iconFill: "rgba(255, 255, 255, 0.28)",
    shine: 0.22,
  },
  or: {
    ring: ["#fff3c4", "#c9902a"],
    face: ["#6f8cfb", "#3451d1"],
    icon: "#ffd665",
    iconFill: "rgba(255, 255, 255, 0.16)",
    shine: 0.22,
  },
  a_obtenir: {
    ring: ["#f6f7f9", "#d3d8e2"],
    face: ["#eceef3", "#d5d9e2"],
    icon: "#8b93a7",
    iconFill: "rgba(139, 147, 167, 0.12)",
    shine: 0.6,
  },
} satisfies Record<string, BadgeStyle>;

export type BadgeStyleName = keyof typeof BADGE_STYLES;

/** Teinte d'un badge selon son code et son obtention. */
export function badgeStyle(code: string, unlocked: boolean): BadgeStyleName {
  if (!unlocked) return "a_obtenir";
  return code === "main_d_or" ? "or" : "obtenu";
}
