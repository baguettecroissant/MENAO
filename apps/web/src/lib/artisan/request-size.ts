import {
  JOB_SIZE_BASES,
  JOB_SIZE_CLASSES,
  JOB_SIZE_CONFIDENCES,
  PRESTATIONS,
  jobRangesOverlap,
} from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { formatJobEuros, type JobRange } from "./job-range";

/**
 * Taille estimée d'une demande (F-334, ADR 0517), lue dans le détail de la demande reçue par
 * l'artisan (artisan_request_detail). Jamais montrée au particulier.
 */

const t = fr.pro.onboarding.requests.size;

const cents = z.number().int().nonnegative();

/** Champs de taille du détail de la demande ; absents des anciennes demandes. */
const sizeSchema = z.object({
  size_min_cents: cents,
  size_max_cents: cents.nullable(),
  size_class: z.enum(JOB_SIZE_CLASSES),
  size_confidence: z.enum(JOB_SIZE_CONFIDENCES),
  size_basis: z.enum(JOB_SIZE_BASES),
  size_prestations: z
    .array(z.object({ code: z.string(), qty: z.number().nullable().optional() }))
    .nullable()
    .catch(null),
});

/** Carte « Taille estimée par MENAO », prête à afficher. */
export type RequestSizeView = {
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
  const unit = t.units[prestation.unit];
  const label = prestation.label.charAt(0).toLowerCase() + prestation.label.slice(1);
  return qty && unit ? `${label} (${qty.toLocaleString("fr-FR")}\u00a0${unit})` : label;
}

/** Carte de taille d'une demande ; null sans estimation (anciennes demandes) ou si illisible. */
export function requestSizeView(data: unknown, artisanRange: JobRange): RequestSizeView | null {
  const parsed = sizeSchema.safeParse(data);
  if (!parsed.success) return null;
  const s = parsed.data;
  const min = formatJobEuros(s.size_min_cents);
  const range =
    s.size_max_cents === null ? t.rangeFrom(min) : t.range(min, formatJobEuros(s.size_max_cents));
  const prestations = (s.size_prestations ?? []).flatMap((p) => {
    const label = prestationLabel(p.code, p.qty);
    return label ? [label] : [];
  });
  const basis = prestations.length > 0 ? prestations.join(", ") : (t.basis[s.size_basis] ?? null);
  return {
    headline: t.headline(t.classes[s.size_class] ?? "", range),
    basedOn: basis ? t.basedOn(basis) : null,
    confidence: t.confidence[s.size_confidence] ?? "",
    inRange: jobRangesOverlap(
      artisanRange.minCents,
      artisanRange.maxCents,
      s.size_min_cents,
      s.size_max_cents,
    ),
  };
}
