import "server-only";
import { formatCoefficient, type QuoteLineType, type QuoteUnit } from "@menao/core";
import { planRights } from "@/lib/artisan/plan-rights";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type StandardDraftLine = {
  designation: string;
  type: QuoteLineType;
  unit: QuoteUnit;
  quantityMilli: number;
  unitPriceHtCents: number;
  unitCostCents: number | null;
  active: boolean;
};

/**
 * « Mes réglages de devis » (F-235, maquette du lot 94) : brouillon automatique, ordre des prix,
 * lignes ajoutées à chaque brouillon et réglages de chiffrage, sur un seul écran.
 */
export type QuoteSettingsView = {
  /** Brouillon automatique compris dans la formule (Premium et Ultimate). */
  allowed: boolean;
  autoDraft: boolean;
  works: number;
  standard: StandardDraftLine[];
  settings: {
    hourCostCents: number | null;
    hourPriceCents: number | null;
    coef: string;
    alertBp: number | null;
  };
};

export async function loadQuoteSettingsView(supabase: Client): Promise<QuoteSettingsView> {
  const [rights, { data: s }, { count }, { data: lines }] = await Promise.all([
    planRights(supabase),
    supabase
      .from("artisan_pricing_settings")
      .select("auto_draft, hour_cost_cents, hour_price_cents, supply_coef_bp, margin_alert_bp")
      .maybeSingle(),
    supabase.from("artisan_works").select("id", { count: "exact", head: true }),
    supabase
      .from("artisan_draft_lines")
      .select(
        "designation, line_type, unit, quantity_milli, unit_price_ht_cents, unit_cost_cents, active",
      )
      .order("position"),
  ]);
  return {
    allowed: rights.quoteDraft,
    autoDraft: s?.auto_draft ?? true,
    works: count ?? 0,
    standard: (lines ?? []).map((l) => ({
      designation: l.designation,
      type: l.line_type,
      unit: l.unit,
      quantityMilli: l.quantity_milli,
      unitPriceHtCents: l.unit_price_ht_cents,
      unitCostCents: l.unit_cost_cents,
      active: l.active,
    })),
    settings: {
      hourCostCents: s?.hour_cost_cents ?? null,
      hourPriceCents: s?.hour_price_cents ?? null,
      coef: formatCoefficient(s?.supply_coef_bp ?? 10_000),
      alertBp: s?.margin_alert_bp ?? null,
    },
  };
}
