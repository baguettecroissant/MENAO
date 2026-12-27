/**
 * Appels d'offres (F-136, ADR 0287) : totaux du DPGF chiffré et écarts de quantités avec celui de
 * l'architecte, aux règles d'arrondi des devis.
 */
import type { DpgfUnit } from "./dpgf";
import { QUOTE_LIMITS, QUOTE_SECTION_MAX_LENGTH, lineTotalHtCents, quoteTotals } from "./quote";
import type { LineOrigin } from "./quote-draft";

export type TenderLineAmounts = {
  kind: "titre" | "poste";
  /** Quantité retenue par l'artisan (celle de l'architecte au départ). */
  quantityMilli: number | null;
  architectQuantityMilli: number | null;
  unitPriceHtCents: number | null;
  /** Option ou variante (F-414) : chiffrée à part, jamais dans le total. */
  isOption?: boolean;
};

export type TenderTotals = {
  /** Offre de base : options et variantes exclues. */
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  posts: number;
  /** Postes avec une quantité et un prix. */
  priced: number;
  toPrice: number;
  /** Options et variantes : nombre de postes et montant HT de ceux qui sont chiffrés. */
  options: number;
  optionsHtCents: number;
};

export function tenderTotals(lines: readonly TenderLineAmounts[], vatRateBp: number): TenderTotals {
  const posts = lines.filter((l) => l.kind === "poste");
  const priced = posts.filter((l) => l.quantityMilli !== null && l.unitPriceHtCents !== null);
  const totals = quoteTotals(
    priced.map((l) => ({
      isOption: l.isOption,
      quantityMilli: l.quantityMilli ?? 0,
      unitPriceHtCents: l.unitPriceHtCents ?? 0,
      vatRateBp,
    })),
  );
  return {
    totalHtCents: totals.totalHtCents,
    totalTvaCents: totals.totalTvaCents,
    totalTtcCents: totals.totalTtcCents,
    posts: posts.length,
    priced: priced.length,
    toPrice: posts.length - priced.length,
    options: posts.filter((l) => l.isOption).length,
    optionsHtCents: priced.reduce(
      (sum, l) =>
        l.isOption ? sum + lineTotalHtCents(l.quantityMilli ?? 0, l.unitPriceHtCents ?? 0) : sum,
      0,
    ),
  };
}

/**
 * Écarts avec le DPGF de l'architecte : postes dont l'artisan a changé la quantité, et montant HT
 * des quantités en plus (travaux qu'un forfait laisserait à sa charge s'il gardait celles du DPGF).
 */
export function tenderGaps(lines: readonly TenderLineAmounts[]): {
  changed: number;
  /** Postes dont la quantité retenue dépasse celle de l'architecte. */
  underestimated: number;
  underestimatedHtCents: number;
} {
  let changed = 0;
  let underestimated = 0;
  let underestimatedHtCents = 0;
  for (const l of lines) {
    if (l.kind !== "poste" || l.quantityMilli === null || l.architectQuantityMilli === null)
      continue;
    if (l.quantityMilli === l.architectQuantityMilli) continue;
    changed++;
    if (l.quantityMilli > l.architectQuantityMilli) underestimated++;
    if (l.quantityMilli > l.architectQuantityMilli && l.unitPriceHtCents !== null) {
      underestimatedHtCents += lineTotalHtCents(
        l.quantityMilli - l.architectQuantityMilli,
        l.unitPriceHtCents,
      );
    }
  }
  return { changed, underestimated, underestimatedHtCents };
}

// ---------------------------------------------------------------------------------------------
// DPGF repris dans un devis MENAO (F-138, ADR 0289)
// ---------------------------------------------------------------------------------------------

export type TenderPostForQuote = {
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
  unit: DpgfUnit | null;
  quantityMilli: number | null;
  unitPriceHtCents: number | null;
  isOption?: boolean;
  /** Ouvrage dont vient le prix : il suit la ligne, avec son coût et ses fournitures (F-421). */
  priceSource?: string | null;
  priceReference?: string | null;
  /** Ouvrage de la bibliothèque de l'entreprise, et son coût. */
  workId?: string | null;
  unitCostCents?: number | null;
};

export type TenderQuoteLine = {
  type: "autre";
  designation: string;
  description: string | null;
  /** Lot du DPGF : une partie du devis, avec son sous-total. */
  section?: string;
  quantityMilli: number;
  unit: DpgfUnit;
  unitPriceHtCents: number;
  vatRateBp: number;
  /** En option dans le DPGF : le devis la montre au client, hors du total. */
  isOption?: boolean;
  /** Privés, jamais lus par le client : la marge du devis et la liste de fournitures. */
  unitCostCents: number | null;
  workId: string | null;
  origin: LineOrigin | null;
};

/** Ouvrage dont vient le prix d'un poste ; rien pour un prix tapé à la main. */
export function priceOrigin(
  priceSource: string | null | undefined,
  priceReference: string | null | undefined,
): LineOrigin | null {
  const source = (["bibliotheque", "devis", "menao"] as const).find((s) => s === priceSource);
  if (!source || !priceReference) return null;
  return {
    source,
    group: null,
    estimated: false,
    extract: null,
    quantityNote: null,
    priceRef: priceReference,
    verified: true,
  };
}

/**
 * Lignes de devis tirées d'un DPGF chiffré : les postes avec une quantité et un prix, désignation
 * précédée du n° du poste, chaque lot en partie du devis (F-390), unité inconnue comptée au
 * forfait, TVA de l'offre. Une désignation plus longue qu'une ligne de devis reste entière en
 * description.
 * Les postes incomplets sont comptés à part ; au-delà de la limite de lignes d'un devis (en tenant
 * compte des lignes déjà présentes), le reste est compté comme coupé.
 */
export function tenderQuoteLines(
  posts: readonly TenderPostForQuote[],
  vatRateBp: number,
  existingLines: number,
): { lines: TenderQuoteLine[]; skipped: number; truncated: number } {
  const room = Math.max(0, QUOTE_LIMITS.maxLines - existingLines);
  const lines: TenderQuoteLine[] = [];
  let skipped = 0;
  let truncated = 0;
  for (const p of posts) {
    if (p.kind !== "poste") continue;
    if (
      p.quantityMilli === null ||
      p.quantityMilli <= 0 ||
      p.quantityMilli > QUOTE_LIMITS.maxQuantityMilli ||
      p.unitPriceHtCents === null
    ) {
      skipped++;
      continue;
    }
    if (lines.length >= room) {
      truncated++;
      continue;
    }
    const designation = [p.code, p.designation].filter(Boolean).join(" ");
    const lot = p.lot?.trim().slice(0, QUOTE_SECTION_MAX_LENGTH).trim();
    lines.push({
      type: "autre",
      designation: designation.slice(0, QUOTE_LIMITS.designationMaxLength),
      description:
        designation.length > QUOTE_LIMITS.designationMaxLength
          ? p.designation.slice(0, QUOTE_LIMITS.descriptionMaxLength)
          : null,
      ...(lot ? { section: lot } : {}),
      quantityMilli: p.quantityMilli,
      unit: p.unit ?? "forfait",
      unitPriceHtCents: p.unitPriceHtCents,
      vatRateBp,
      ...(p.isOption ? { isOption: true } : {}),
      unitCostCents: p.unitCostCents ?? null,
      workId: p.workId ?? null,
      origin: priceOrigin(p.priceSource, p.priceReference),
    });
  }
  return { lines, skipped, truncated };
}
