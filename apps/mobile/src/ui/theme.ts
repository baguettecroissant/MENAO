import { colors, nativeRadius, nativeTouchTarget, netteColors } from "@menao/ui-tokens";

/** Ombre douce et chaude des cartes de l'espace artisan, comme sur le site (`.wk .shadow-card`). */
const cardShadow = "0 1px 2px rgba(60, 44, 14, 0.06), 0 16px 34px -20px rgba(60, 44, 14, 0.32)";

/**
 * Thème de l'application native : mêmes couleurs, rayons et cible tactile que le site. Refonte
 * « Nette » (ADR 0245) : Inter pour les textes, Inter Tight pour les titres et les grands chiffres
 * (`display`), gris secondaires plus foncés, comme les espaces connectés du site.
 */
export const theme = {
  colors: {
    ...colors,
    ...netteColors,
    /** Aplats de l'espace artisan (« Établi », F-452) : `--color-ink` du site. */
    ink: "#2746c9",
    /** Papier des barres et des feuilles de l'espace artisan (en-tête, pied d'écran, menu « + »). */
    paper: "#fffdf8",
  },
  radius: nativeRadius,
  touchTarget: nativeTouchTarget,
  font: {
    regular: "Inter_400Regular",
    medium: "Inter_500Medium",
    semibold: "Inter_600SemiBold",
    bold: "Inter_700Bold",
    display: "InterTight_700Bold",
  },
  spacing: (n: number) => n * 4,
  cardShadow,
  /** Carte de l'espace artisan : arrondi et ombre du site. */
  sheet: {
    borderRadius: 20,
    boxShadow: cardShadow,
  },
  /** Texte blanc posé sur un décor : ombre marine, comme sur le site. */
  onPhoto: {
    textShadowColor: "rgba(8, 24, 72, 0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
} as const;
