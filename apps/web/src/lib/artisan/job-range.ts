import { JOB_SIZE_STEPS_CENTS } from "@menao/core";
import { fr } from "@/i18n/fr";

/**
 * Taille de chantiers de l'artisan (F-334, ADR 0517) : crans du curseur et textes affichés autour.
 * Les crans viennent du cœur ; la position 0 à n-1 est un montant, la dernière est « sans limite ».
 */

const t = fr.pro.onboarding.trades.jobRange;

/** Montants des crans, en centimes (sans le « sans limite »). */
export const JOB_STEPS: readonly number[] = JOB_SIZE_STEPS_CENTS;

/** Position « sans limite » : juste après le dernier montant. */
export const UNLIMITED_INDEX = JOB_STEPS.length;

export type JobRange = { minCents: number; maxCents: number | null };

/** Cran le plus proche d'un montant (null : sans limite). */
export function stepIndex(cents: number | null): number {
  if (cents === null) return UNLIMITED_INDEX;
  let best = 0;
  JOB_STEPS.forEach((step, i) => {
    if (Math.abs(step - cents) < Math.abs((JOB_STEPS[best] ?? 0) - cents)) best = i;
  });
  return best;
}

/** Montant d'un cran (null : sans limite). */
export function stepCents(index: number): number | null {
  return index >= UNLIMITED_INDEX ? null : (JOB_STEPS[index] ?? null);
}

const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** « 1 000 € », « sans limite » pour null. */
export function formatJobEuros(cents: number | null): string {
  if (cents === null) return t.unlimited;
  return `${integer.format(Math.round(cents / 100))}\u00a0€`;
}

/** Repère sous le curseur : « 300 », « 1 000 », « 10 k », « ∞ ». */
export function tickLabel(cents: number | null): string {
  if (cents === null) return t.infinity;
  const euros = Math.round(cents / 100);
  return euros >= 10_000 ? t.thousands(euros / 1000) : integer.format(euros);
}

/** Fourchette en une ligne : « De 1 000 € à sans limite ». */
export function jobRangeLabel(range: JobRange): string {
  return t.label(formatJobEuros(range.minCents), formatJobEuros(range.maxCents));
}

/** Aucune restriction : de 0 € à sans limite. */
export function isOpenRange(range: JobRange): boolean {
  return range.minCents <= 0 && range.maxCents === null;
}

/**
 * Phrase d'effet du curseur : ce que l'artisan ne recevra plus, côté petits chantiers (gras au
 * milieu) et côté gros chantiers. Rien quand la fourchette est ouverte de ce côté.
 */
export function jobRangeEffect(range: JobRange): {
  small: readonly [string, string, string] | null;
  big: string | null;
} {
  const min = range.minCents;
  const small =
    min <= 0
      ? null
      : min <= 100_000
        ? t.small.depannages
        : min <= 500_000
          ? t.small.petits
          : min <= 2_000_000
            ? t.small.renovations
            : t.small.gros;
  const max = range.maxCents;
  const label = formatJobEuros(max);
  const big =
    max === null
      ? null
      : max <= 100_000
        ? t.big.petits(label)
        : max <= 2_000_000
          ? t.big.renovations(label)
          : t.big.gros(label);
  return { small, big };
}

/** Aperçu de la zone (artisan_job_range_preview). */
export type JobRangePreview = { total: number; excluded_small: number; excluded_big: number };

/** Seuil sous lequel la part écartée n'est pas montrée : trop peu de demandes pour être juste. */
export const PREVIEW_MIN_TOTAL = 20;

/** Part des demandes de la zone écartées, en dixièmes ; null sous le seuil. */
export function excludedTenths(preview: JobRangePreview | null): number | null {
  if (!preview || preview.total < PREVIEW_MIN_TOTAL) return null;
  const excluded = preview.excluded_small + preview.excluded_big;
  return Math.min(10, Math.round((excluded / preview.total) * 10));
}

/**
 * Fourchette reçue du formulaire : minimum et maximum sur les crans (maximum vide : sans limite),
 * minimum strictement inférieur au maximum. Null si invalide.
 */
export function parseJobRange(
  min: string | null | undefined,
  max: string | null | undefined,
): JobRange | null {
  const minCents = Number(min ?? "0");
  if (!JOB_STEPS.includes(minCents)) return null;
  if (!max) return { minCents, maxCents: null };
  const maxCents = Number(max);
  if (!JOB_STEPS.includes(maxCents) || maxCents <= minCents) return null;
  return { minCents, maxCents };
}
