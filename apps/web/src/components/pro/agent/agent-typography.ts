import { frenchSpacing } from "@/lib/site/typography";

/** « 8 h », « 18 h 15 », « 32 m² » : ni l'unité ni les minutes ne passent seules à la ligne. */
const UNIT = /(\d) (?=(?:h|min|km|m²|m³|m|€|%)(?![\p{L}\d]))/gu;
const MINUTES = /(\d\u00a0h) (?=\d{2}(?!\d))/g;

/** Texte d'une réponse ou d'une carte de l'assistante. */
export const agentTypography = (text: string): string =>
  frenchSpacing(text).replace(UNIT, "$1\u00a0").replace(MINUTES, "$1\u00a0");
