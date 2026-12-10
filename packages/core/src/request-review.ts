/**
 * Vérification des critères d'une demande (F-271, ADR 0467) : jauge « Demande complétée » et
 * badges « Détecté » des critères remplis par l'analyse IA.
 */

/** Ce qui compte dans la jauge : le budget (facultatif) et les autres métiers n'y entrent pas. */
export type RequestCompletionInput = {
  tradeCode: string | null;
  villeCodeInsee: string | null;
  /** Délai choisi : urgence, « dès que possible » ou une date (pas « je ne sais pas encore »). */
  delayChosen: boolean;
  workTypeCount: number;
  lieuType: string | null;
  surface: string | null;
  photoCount: number;
};

export type RequestCompletion = { done: number; total: number; percent: number };

/**
 * Part de la demande renseignée, en pourcentage entier : métier, ville, délai, travaux, lieu,
 * surface et photos comptent chacun pour un.
 */
export function requestCompletion(p: RequestCompletionInput): RequestCompletion {
  const items = [
    Boolean(p.tradeCode),
    Boolean(p.villeCodeInsee),
    p.delayChosen,
    p.workTypeCount > 0,
    Boolean(p.lieuType),
    Boolean(p.surface),
    p.photoCount > 0,
  ];
  const done = items.filter(Boolean).length;
  return { done, total: items.length, percent: Math.round((done / items.length) * 100) };
}

/** Ce que l'analyse IA a relevé dans la description (colonne `projects.ai_analysis`). */
export type AnalysisHints = { trade: string | null; city: string | null; postcode: string | null };

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/** Relevé de l'analyse, lu sans faire confiance à la forme du JSON enregistré. */
export function analysisHints(raw: unknown): AnalysisHints {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { trade: text(r.metier), city: text(r.ville), postcode: text(r.code_postal) };
}

/** Nom de commune comparable : minuscules, sans accents, tirets et apostrophes en espaces. */
function cityKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[-'’\s]+/g, " ")
    .replace(/^saint /, "st ")
    .replace(/ saint /g, " st ")
    .trim();
}

/**
 * Critères encore tels que l'analyse les a trouvés : badge « Détecté ». Un métier ou une ville
 * changés par le particulier, ou repris de son logement, ne sont pas marqués.
 */
export function detectedCriteria(
  hints: AnalysisHints,
  current: { tradeCode: string | null; villeNom: string | null; codePostal: string | null },
): { trade: boolean; city: boolean } {
  const trade = Boolean(hints.trade && current.tradeCode === hints.trade);
  const sameName = Boolean(
    hints.city && current.villeNom && cityKey(hints.city) === cityKey(current.villeNom),
  );
  const samePostcode = Boolean(
    hints.city && hints.postcode && current.codePostal && hints.postcode === current.codePostal,
  );
  return { trade, city: sameName || samePostcode };
}
