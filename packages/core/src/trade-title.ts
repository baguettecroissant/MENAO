/**
 * Intitulé des métiers au féminin (F-270, ADR 0466) : l'artisan choisit dans son profil d'afficher
 * ses métiers au féminin (« Climaticienne », « Plombière ») ; masculin par défaut. Sert sur la fiche
 * publique, la carte de visite et les résultats, sur le site et dans l'application. Les codes sont
 * ceux de la table `trades` ; un code inconnu garde l'intitulé de la base.
 */
export const TRADE_FEMININE: Readonly<Record<string, string>> = {
  electricien: "Électricienne",
  plombier: "Plombière / chauffagiste",
  climaticien: "Climaticienne",
  macon: "Maçonne",
  peintre: "Peintre",
  plaquiste: "Plaquiste / staffeuse",
  carreleur: "Carreleuse",
  menuisier: "Menuisière / fermetures",
  couvreur: "Couvreuse / charpentière",
  etancheur: "Étancheuse",
  facadier: "Façadière",
  serrurier: "Serrurière",
  terrassier: "Terrassière",
  paysagiste: "Jardinière / paysagiste",
};

/**
 * Métiers fusionnés (F-272, ADR 0468) : ancien code → code gardé. Les anciens codes restent
 * désactivés dans la table `trades` ; un lien, un brouillon ou une ancienne version de l'application
 * qui les emploie encore est ramené au métier gardé.
 */
export const MERGED_TRADES: Readonly<Record<string, string>> = {
  chauffagiste: "plombier",
  charpentier: "couvreur",
};

/** Code métier à jour : le code gardé pour un métier fusionné, sinon le code tel quel. */
export function currentTradeCode(code: string): string {
  return MERGED_TRADES[code] ?? code;
}

/**
 * Intitulé au pluriel et en minuscules, pour les phrases (« des artisans plombiers /
 * chauffagistes ») : chaque partie séparée par « / » prend la marque du pluriel.
 */
export function tradePlural(label: string): string {
  return label
    .toLowerCase()
    .split(" / ")
    .map((part) => (/[sxz]$/.test(part) ? part : `${part}s`))
    .join(" / ");
}

/** Intitulé d'un métier selon le choix de l'artisan : la forme de la base, ou son féminin. */
export function tradeTitle(
  trade: { code: string; label: string },
  feminine: boolean | null | undefined,
): string {
  return (feminine && TRADE_FEMININE[trade.code]) || trade.label;
}

/**
 * Métier principal (F-270) : celui choisi par l'artisan s'il fait toujours partie de ses métiers,
 * sinon le premier. Null sans métier.
 */
export function mainTradeCode(
  codes: readonly string[],
  chosen: string | null | undefined,
): string | null {
  if (chosen && codes.includes(chosen)) return chosen;
  return codes[0] ?? null;
}

/** Métiers avec le principal en tête, les autres dans leur ordre. */
export function withMainTradeFirst<T extends { code: string }>(
  trades: readonly T[],
  chosen: string | null | undefined,
): T[] {
  const main = mainTradeCode(
    trades.map((t) => t.code),
    chosen,
  );
  return [...trades].sort((a, b) => Number(b.code === main) - Number(a.code === main));
}
