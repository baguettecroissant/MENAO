import type { QuoteLineInput } from "@menao/validation";
import type { Database } from "@menao/db";

type Row = Pick<
  Database["public"]["Tables"]["quote_lines"]["Row"],
  | "type"
  | "designation"
  | "description"
  | "quantity_milli"
  | "unit"
  | "unit_price_ht_cents"
  | "vat_rate_bp"
  | "section"
  | "is_option"
  | "unit_label"
>;

/**
 * Ligne enregistrée → ligne de l'éditeur. Partie, option et unité libre (lot 111) seulement quand
 * elles servent : une ligne ordinaire garde exactement la forme d'avant.
 */
export function editorLine(l: Row): QuoteLineInput {
  return {
    type: l.type,
    designation: l.designation,
    description: l.description ?? "",
    quantityMilli: l.quantity_milli,
    unit: l.unit,
    unitPriceHtCents: l.unit_price_ht_cents,
    vatRateBp: l.vat_rate_bp,
    ...(l.section ? { section: l.section } : {}),
    ...(l.is_option ? { isOption: true } : {}),
    ...(l.unit_label ? { unitLabel: l.unit_label } : {}),
  };
}

/** Colonnes lues pour `editorLine`. */
export const EDITOR_LINE_COLUMNS =
  "position, type, designation, description, quantity_milli, unit, unit_price_ht_cents, vat_rate_bp, section, is_option, unit_label";
