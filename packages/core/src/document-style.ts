/**
 * Habillage des documents de l'artisan (lot 116, F-307, ADR 0499) : modèle de mise en page et
 * couleur, les mêmes sur les devis, factures, acomptes et avenants. « Classique » en bleu MENAO est
 * le document d'avant le lot : qui ne touche à rien garde exactement le même PDF.
 */

export const DOCUMENT_TEMPLATES = ["classique", "moderne", "compact"] as const;
export type DocumentTemplate = (typeof DOCUMENT_TEMPLATES)[number];

/**
 * Six teintes lisibles à l'impression : texte de couleur sur blanc et texte blanc sur la couleur
 * (bandeau du modèle Moderne) atteignent tous deux le contraste 4,5:1. `soft` : fond pâle des
 * encadrés (client, en-tête du tableau, total).
 */
export const DOCUMENT_COLORS = {
  bleu: { hex: "#4869f6", soft: "#f1f4fe" },
  marine: { hex: "#1e3a8a", soft: "#eff1f7" },
  sapin: { hex: "#0f766e", soft: "#eef5f5" },
  terracotta: { hex: "#b4532a", soft: "#faf3f0" },
  anthracite: { hex: "#374151", soft: "#f1f2f3" },
  bordeaux: { hex: "#9f1239", soft: "#f8eef1" },
} as const;
export type DocumentColor = keyof typeof DOCUMENT_COLORS;
/** Les six teintes, dans l'ordre des réglages. */
export const DOCUMENT_COLOR_KEYS = [
  "bleu",
  "marine",
  "sapin",
  "terracotta",
  "anthracite",
  "bordeaux",
] as const satisfies readonly DocumentColor[];

export type DocumentStyle = { template: DocumentTemplate; color: DocumentColor };
export const DEFAULT_DOCUMENT_STYLE: DocumentStyle = { template: "classique", color: "bleu" };

export const isDocumentTemplate = (value: unknown): value is DocumentTemplate =>
  typeof value === "string" && (DOCUMENT_TEMPLATES as readonly string[]).includes(value);
export const isDocumentColor = (value: unknown): value is DocumentColor =>
  typeof value === "string" && Object.hasOwn(DOCUMENT_COLORS, value);

/**
 * Habillage lu dans un document figé (`issuer.doc_style`) ou dans les réglages. Valeur absente
 * ou inconnue : Classique bleu, l'habillage des documents produits avant le lot 116.
 */
export function documentStyle(value: unknown): DocumentStyle {
  const style = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    template: isDocumentTemplate(style.template) ? style.template : DEFAULT_DOCUMENT_STYLE.template,
    color: isDocumentColor(style.color) ? style.color : DEFAULT_DOCUMENT_STYLE.color,
  };
}

/** Composantes d'une couleur « #rrggbb », de 0 à 1. */
export function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((c) => c / 255) as [
    number,
    number,
    number,
  ];
}

/** Luminance relative (WCAG 2). */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rapport de contraste entre deux couleurs (WCAG 2), de 1 à 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
