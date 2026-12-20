import { JOB_SIZE_CLASSES, JOB_SIZE_STEPS_CENTS, PRESTATIONS, jobRangesOverlap } from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";

/**
 * Taille de chantiers de l'artisan (F-334, ADR 0517), comme sur le site : crans du curseur, textes
 * autour (fourchette, phrase d'effet, part des demandes écartées) et carte « Taille estimée par
 * MENAO » d'une demande reçue. Les crans et le barème viennent de @menao/core ; ici seulement la
 * mise en mots, testée (job-range.test.ts).
 */

const t = fr.proTrades.jobRange;
const s = fr.proRequests.size;

/** Montants des crans, en centimes, croissants (sans le « sans limite »). */
export const JOB_STEPS: readonly number[] = (JOB_SIZE_STEPS_CENTS as readonly (number | null)[])
  .filter((step): step is number => typeof step === "number")
  .sort((a, b) => a - b);

/** Position « sans limite » : juste après le dernier montant. */
export const UNLIMITED_INDEX = JOB_STEPS.length;

/** Fourchette de l'artisan ; maxCents null : sans limite. */
export type JobRange = { minCents: number; maxCents: number | null };

/** Fourchette ouverte (réglage par défaut) : de 0 € à sans limite. */
export const OPEN_RANGE: JobRange = { minCents: 0, maxCents: null };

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
  return index >= UNLIMITED_INDEX ? null : (JOB_STEPS[Math.max(0, index)] ?? null);
}

/** Fourchette rangée sur les crans, minimum strictement sous le maximum. */
export function snapRange(range: JobRange): { minIndex: number; maxIndex: number } {
  const maxIndex = Math.max(1, stepIndex(range.maxCents));
  const minIndex = Math.min(stepIndex(range.minCents), maxIndex - 1);
  return { minIndex, maxIndex };
}

/** Fourchette correspondant à deux positions du curseur. */
export function rangeOf(minIndex: number, maxIndex: number): JobRange {
  return { minCents: stepCents(minIndex) ?? 0, maxCents: stepCents(maxIndex) };
}

const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** « 1 000 » : espace insécable des milliers, la même sur iPhone, Android et Node. */
function euroNumber(cents: number): string {
  return integer.format(Math.round(cents / 100)).replace(/\s/gu, "\u00a0");
}

/** « 1 000 € », « sans limite » pour null. */
export function formatJobEuros(cents: number | null): string {
  return cents === null ? t.unlimited : `${euroNumber(cents)}\u00a0€`;
}

/** Repère sous le curseur : « 300 », « 1 000 », « 10 k », « ∞ ». */
export function tickLabel(cents: number | null): string {
  if (cents === null) return t.infinity;
  const euros = Math.round(cents / 100);
  return euros >= 10_000 ? t.thousands(euros / 1000) : euroNumber(cents);
}

/** Fourchette en une ligne : « De 1 000 € à sans limite » (aussi lue par VoiceOver). */
export function jobRangeLabel(range: JobRange): string {
  return t.label(formatJobEuros(range.minCents), formatJobEuros(range.maxCents));
}

/** Aucune restriction : de 0 € à sans limite. */
export function isOpenRange(range: JobRange): boolean {
  return range.minCents <= 0 && range.maxCents === null;
}

/**
 * Phrase d'effet du curseur : ce que l'artisan ne recevra plus côté petits chantiers (début,
 * partie en gras, fin) et côté gros chantiers. null quand la fourchette est ouverte de ce côté.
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
  return { small: small as readonly [string, string, string] | null, big };
}

/** Aperçu de la zone (artisan_job_range_preview). */
export type JobRangePreview = { total: number; excluded_small: number; excluded_big: number };

const previewSchema = z.object({
  total: z.number().int().nonnegative(),
  excluded_small: z.number().int().nonnegative(),
  excluded_big: z.number().int().nonnegative(),
});

/** Réponse de artisan_job_range_preview (objet, ou ligne unique d'un tableau) ; null si illisible. */
export function parseJobRangePreview(data: unknown): JobRangePreview | null {
  const parsed = previewSchema.safeParse(Array.isArray(data) ? data[0] : data);
  return parsed.success ? parsed.data : null;
}

/** Seuil sous lequel la part écartée n'est pas montrée : trop peu de demandes pour être juste. */
export const PREVIEW_MIN_TOTAL = 20;

/** Part des demandes de la zone écartées, en dixièmes ; null sous le seuil. */
export function excludedTenths(preview: JobRangePreview | null): number | null {
  if (!preview || preview.total < PREVIEW_MIN_TOTAL) return null;
  const excluded = preview.excluded_small + preview.excluded_big;
  return Math.min(10, Math.round((excluded / preview.total) * 10));
}

/** Rappel du refus « trop petit » / « trop gros » : où commence ou s'arrête la fourchette. */
export function refusalRangeReminder(reason: "trop_petit" | "trop_gros", range: JobRange): string {
  const r = fr.proRequests;
  if (reason === "trop_petit") return r.rangeStartsAt(formatJobEuros(range.minCents));
  return range.maxCents === null ? r.rangeUnlimited : r.rangeEndsAt(formatJobEuros(range.maxCents));
}

// ---------------------------------------------------------------------------------------------
// Taille estimée d'une demande reçue (jamais montrée au particulier)
// ---------------------------------------------------------------------------------------------

const cents = z.number().int().nonnegative();

/** Champs de taille du détail de la demande (artisan_request_detail) ; absents des anciennes. */
const sizeSchema = z.object({
  size_min_cents: cents,
  size_max_cents: cents.nullable(),
  size_class: z.enum(JOB_SIZE_CLASSES),
  size_confidence: z.enum(["haute", "moyenne", "faible"]),
  size_basis: z.string().nullable().catch(null),
  size_prestations: z
    .array(z.object({ code: z.string(), qty: z.number().nullable().optional() }))
    .nullable()
    .catch(null),
});

const budgetSchema = z.object({
  budget: z.enum(["moins_1000", "1000_5000", "5000_15000", "15000_50000", "plus_50000"]),
});

/** Carte de taille d'une demande, prête à afficher. */
export type RequestSizeView =
  /** Le client a donné un budget : il passe toujours avant l'estimation. */
  | { kind: "budget"; text: string }
  | {
      kind: "estimate";
      /** « Rénovation · 8 000 à 20 000 € ». */
      headline: string;
      /** « D'après : … » ; null si rien à citer. */
      basedOn: string | null;
      confidence: string;
      /** La fourchette de l'artisan recoupe l'estimation. */
      inRange: boolean;
    };

/** Libellé d'une prestation reconnue, avec sa quantité (« … (6 m²) »). */
function prestationLabel(code: string, qty: number | null | undefined): string | null {
  const prestation = PRESTATIONS.find((p) => p.code === code);
  if (!prestation) return null;
  const unit = s.units[prestation.unit] ?? "";
  const label = prestation.label.charAt(0).toLowerCase() + prestation.label.slice(1);
  return qty && unit ? `${label} (${integer.format(qty)}\u00a0${unit})` : label;
}

/**
 * Carte « Taille estimée par MENAO » à partir de la réponse brute de artisan_request_detail :
 * budget du client s'il en a donné un, sinon l'estimation ; null pour les anciennes demandes.
 */
export function requestSizeView(data: unknown, artisanRange: JobRange): RequestSizeView | null {
  const budget = budgetSchema.safeParse(data);
  if (budget.success) return { kind: "budget", text: s.budget(s.budgets[budget.data.budget]) };
  const parsed = sizeSchema.safeParse(data);
  if (!parsed.success) return null;
  const e = parsed.data;
  const min = euroNumber(e.size_min_cents);
  const range =
    e.size_max_cents === null
      ? s.rangeFrom(formatJobEuros(e.size_min_cents))
      : s.range(min, formatJobEuros(e.size_max_cents));
  const prestations = (e.size_prestations ?? []).flatMap((p) => {
    const label = prestationLabel(p.code, p.qty);
    return label ? [label] : [];
  });
  const basis =
    prestations.length > 0
      ? prestations.join(", ")
      : e.size_basis
        ? (s.basis[e.size_basis] ?? null)
        : null;
  return {
    kind: "estimate",
    headline: s.headline(s.classes[e.size_class], range),
    basedOn: basis ? s.basedOn(basis) : null,
    confidence: s.confidence[e.size_confidence],
    inRange: jobRangesOverlap(
      artisanRange.minCents,
      artisanRange.maxCents,
      e.size_min_cents,
      e.size_max_cents,
    ),
  };
}
