/**
 * Couleurs de l'espace du particulier (F-237, lot 96, ADR 0435), pour le site et l'application :
 * une couleur par métier (pastilles, conversations, documents) et une par rubrique du menu
 * (icône dans une pastille). Texte foncé sur fond doux, contraste AA vérifié par les tests.
 */
export type SoftColor = { fg: string; bg: string };

export const TRADE_COLORS: Record<string, SoftColor> = {
  plombier: { fg: "#0369a1", bg: "#e0f2fe" },
  chauffagiste: { fg: "#c2410c", bg: "#ffedd5" },
  electricien: { fg: "#a16207", bg: "#fef9c3" },
  peintre: { fg: "#7e22ce", bg: "#f3e8ff" },
  carreleur: { fg: "#0f766e", bg: "#ccfbf1" },
  plaquiste: { fg: "#be185d", bg: "#fce7f3" },
  macon: { fg: "#57534e", bg: "#f5f5f4" },
  menuisier: { fg: "#92400e", bg: "#fef3c7" },
  couvreur: { fg: "#b91c1c", bg: "#fee2e2" },
  charpentier: { fg: "#854d0e", bg: "#fefce8" },
  climaticien: { fg: "#0e7490", bg: "#cffafe" },
  facadier: { fg: "#4d7c0f", bg: "#ecfccb" },
  paysagiste: { fg: "#15803d", bg: "#dcfce7" },
  serrurier: { fg: "#334155", bg: "#e2e8f0" },
  terrassier: { fg: "#9f1239", bg: "#ffe4e6" },
};

/** Couleur d'un métier inconnu ou absent (bleu de la marque). */
export const DEFAULT_TRADE_COLOR: SoftColor = { fg: "#3451d1", bg: "#e4eafd" };

export function tradeColor(code: string | null | undefined): SoftColor {
  return (code && TRADE_COLORS[code]) || DEFAULT_TRADE_COLOR;
}

/** Pastille de chaque rubrique du menu du particulier. */
export const CLIENT_NAV_COLORS = {
  accueil: { fg: "#3451d1", bg: "#e4eafd" },
  messages: { fg: "#0f7a55", bg: "#dcf5ea" },
  documents: { fg: "#b45309", bg: "#fef3c7" },
  artisans: { fg: "#be185d", bg: "#fce7f3" },
  logement: { fg: "#6d28d9", bg: "#ede9fe" },
} as const satisfies Record<string, SoftColor>;

/** Bandeau d'accueil du nouveau particulier (dégradé bleu de la marque). */
export const CLIENT_HERO_GRADIENT = {
  css: "radial-gradient(120% 140% at 100% 0%, #7d95ff 0%, #4869f6 38%, #2f45c4 100%)",
  stops: ["#7d95ff", "#4869f6", "#2f45c4"],
} as const;

/**
 * Accueil de l'application « ancienne + bleu » (F-239, lot 98) : lavis bleu en haut de la page,
 * lueur en haut à droite, saisie cerclée de bleu, métiers sur fond bleu clair.
 */
export const CLIENT_HOME_BLUE = {
  washTop: "#dbe3ff",
  washMid: "#e9edfb",
  glow: "#7d95ff",
  ring: "#c7d3ff",
  tile: "#eef2ff",
  tileBorder: "#dfe6ff",
} as const;

/** Carte « à faire » en tête de l'accueil. */
export const CLIENT_TODO_COLORS = { from: "#fff7e0", border: "#f5d98a", icon: "#f59e0b" } as const;

/** Lignes « À faire » du site (lot 107) : argent, signature, réception, avis. */
export const CLIENT_TODO_TONES = {
  argent: { fg: "#3451d1", bg: "#e4eafd" },
  signature: { fg: "#b45309", bg: "#fef3c7" },
  reception: { fg: "#0f5132", bg: "#e8f4ee" },
  avis: { fg: "#7c3aed", bg: "#f3efff" },
} as const;

/** Mon logement : violet, et fenêtres éclairées de l'illustration. */
export const LOGEMENT_COLORS = { fg: "#6d28d9", bar: "#7c3aed", light: "#ffd66b" } as const;

/**
 * Espace artisan « vivant » (lot 101, F-245, ADR 0443 ; site au lot 102, ADR 0444) : une couleur
 * par étape du chantier, la même dans l'application et sur le site (liste, fiche, accueil, agenda).
 */
export const STAGE_COLORS = {
  visite: { fg: "#7c3aed", bg: "#efe8ff" },
  devis: { fg: "#3451d1", bg: "#e4eafd" },
  signe: { fg: "#a14a07", bg: "#fdf0c8" },
  travaux: { fg: "#c2410c", bg: "#ffedd5" },
  reception: { fg: "#0f7a55", bg: "#dcf5ea" },
  clos: { fg: "#4b5366", bg: "#eceae4" },
} as const satisfies Record<string, SoftColor>;
