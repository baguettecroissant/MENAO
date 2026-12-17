import "server-only";
import {
  DEFAULT_DEPOSIT_PERCENT,
  QUOTE_VALIDITY_DAYS,
  formatCoefficient,
  type QuoteLineType,
  type QuoteUnit,
} from "@menao/core";
import { QUOTE_REMINDER_DEFAULTS } from "@menao/validation";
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
  /** Onglet « Présentation » (F-236, ADR 0434) : ce que les clients lisent sur chaque devis. */
  presentation: {
    /** Franchise en base de TVA : pas de choix de taux. */
    vatExempt: boolean;
    defaultVatBp: number | null;
    validityDays: number;
    note: string;
    depositPercent: number;
    startPercent: number;
    /** Nom de l'entreprise, pour l'aperçu. */
    companyName: string;
  };
  /** Relances des devis sans réponse (F-285, ADR 0480). */
  reminders: { days: number; beforeEnd: boolean; message: string };
};

export async function loadQuoteSettingsView(
  supabase: Client,
  artisanId: string,
): Promise<QuoteSettingsView> {
  const [rights, { data: s }, { count }, { data: lines }, { data: artisan }] = await Promise.all([
    planRights(supabase),
    supabase
      .from("artisan_pricing_settings")
      .select(
        "auto_draft, hour_cost_cents, hour_price_cents, supply_coef_bp, margin_alert_bp, default_vat_bp, validity_days, quote_note, quote_reminder_days, quote_reminder_before_end, quote_reminder_message",
      )
      .maybeSingle(),
    supabase.from("artisan_works").select("id", { count: "exact", head: true }),
    supabase
      .from("artisan_draft_lines")
      .select(
        "designation, line_type, unit, quantity_milli, unit_price_ht_cents, unit_cost_cents, active",
      )
      .order("position"),
    supabase
      .from("artisans")
      .select("raison_sociale, assujetti_tva, default_deposit_percent, default_start_percent")
      .eq("id", artisanId)
      .maybeSingle(),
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
    presentation: {
      vatExempt: artisan?.assujetti_tva === false,
      defaultVatBp: s?.default_vat_bp ?? null,
      validityDays: s?.validity_days ?? QUOTE_VALIDITY_DAYS,
      note: s?.quote_note ?? "",
      depositPercent: artisan?.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
      startPercent: artisan?.default_start_percent ?? 0,
      companyName: artisan?.raison_sociale ?? "",
    },
    reminders: {
      days: s?.quote_reminder_days ?? QUOTE_REMINDER_DEFAULTS.days,
      beforeEnd: s?.quote_reminder_before_end ?? QUOTE_REMINDER_DEFAULTS.beforeEnd,
      message: s?.quote_reminder_message ?? QUOTE_REMINDER_DEFAULTS.message,
    },
  };
}
