"use server";

import {
  QUOTE_LINE_TYPES,
  QUOTE_UNITS,
  parseCoefficient,
  parseEuros,
  parseRatePercent,
} from "@menao/core";
import {
  documentStyleSchema,
  paymentDefaultsSchema,
  quotePresentationSchema,
  quoteRemindersSchema,
  retentionSchema,
} from "@menao/validation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { refreshWorkPrices } from "./library";
import { loadQuoteSettingsView, type QuoteSettingsView } from "./quote-settings-view";
import { requireTeamPermission } from "./space";

export type QuoteSettingsResult = { ok: true } | { ok: false; error: string };

/** Relecture de « Mes réglages de devis » (mode appli) : patron et chef d'équipe (RLS). */
export async function refreshQuoteSettingsView(): Promise<QuoteSettingsView> {
  const { supabase, artisanId } = await requireTeamPermission("money");
  return loadQuoteSettingsView(supabase, artisanId);
}

/** « Préparer un brouillon dès que j'accepte une demande » (F-235, ADR 0433). */
export async function setAutoDraft(on: boolean): Promise<QuoteSettingsResult> {
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_set_auto_draft", { p_on: on === true });
  return error ? { ok: false, error: fr.errors.generic } : { ok: true };
}

const standardLines = z
  .array(
    z.object({
      designation: z.string().trim().min(1).max(200),
      type: z.enum(QUOTE_LINE_TYPES),
      unit: z.enum(QUOTE_UNITS),
      quantityMilli: z.number().int().min(1).max(100_000_000),
      unitPriceHtCents: z.number().int().min(0).max(100_000_000),
      unitCostCents: z.number().int().min(0).max(100_000_000).nullable(),
      active: z.boolean(),
    }),
  )
  .max(10);

/** « Ajouté à chaque brouillon » : remplace toutes les lignes (dix au plus). */
export async function saveStandardLines(lines: unknown): Promise<QuoteSettingsResult> {
  const t = fr.pro.quoteSettings;
  const parsed = standardLines.safeParse(lines);
  if (!parsed.success) return { ok: false, error: t.linesInvalid };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_save_draft_lines", { p_lines: parsed.data });
  if (error)
    return { ok: false, error: error.code === "22023" ? error.message : fr.errors.generic };
  return { ok: true };
}

/**
 * Onglet « Présentation » (F-236, ADR 0434) : TVA proposée, validité et note en bas des devis.
 * S'applique aux prochains devis ; ceux déjà envoyés gardent leur document figé.
 */
export async function saveQuotePresentation(input: {
  defaultVatBp: string;
  validityDays: string;
  note: string;
}): Promise<QuoteSettingsResult> {
  const parsed = quotePresentationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? fr.errors.generic };
  }
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_set_quote_presentation", {
    p_default_vat_bp: parsed.data.defaultVatBp as number,
    p_validity_days: parsed.data.validityDays,
    p_note: parsed.data.note,
  });
  if (error)
    return { ok: false, error: error.code === "22023" ? error.message : fr.errors.generic };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Lot 116 (F-307, ADR 0499) : enregistrement automatique, bloc par bloc.
// ---------------------------------------------------------------------------

const ruleError = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

/** Montant en euros saisi (« 55 », « 55,50 ») ; vide = null ; invalide = undefined. */
function euros(value: string): number | null | undefined {
  if (!value.trim()) return null;
  return parseEuros(value) ?? undefined;
}

/**
 * « Mes prix » : prix et coût de l'heure, coefficient des fournitures, alerte de marge. Les prix
 * des ouvrages de la bibliothèque suivent (F-141).
 */
export async function savePricing(input: {
  hourPrice: string;
  hourCost: string;
  coef: string;
  alert: string;
}): Promise<QuoteSettingsResult> {
  const t = fr.pro.library.settings;
  const hourPrice = euros(input.hourPrice);
  const hourCost = euros(input.hourCost);
  const coef = input.coef.trim() ? parseCoefficient(input.coef.trim()) : 10_000;
  const alert = input.alert.trim() ? parseRatePercent(input.alert.trim()) : null;
  if (hourPrice === undefined || hourCost === undefined || coef === null) {
    return { ok: false, error: t.invalid };
  }
  if (input.alert.trim() && alert === null) return { ok: false, error: t.invalid };
  const { supabase, artisanId } = await requireTeamPermission("money");
  const { error } = await supabase.from("artisan_pricing_settings").upsert({
    artisan_id: artisanId,
    hour_cost_cents: hourCost,
    hour_price_cents: hourPrice,
    supply_coef_bp: coef,
    margin_alert_bp: alert,
  });
  if (error) return { ok: false, error: t.invalid };
  await refreshWorkPrices(supabase);
  revalidatePath("/pro/bibliotheque");
  return { ok: true };
}

/** « Mes conditions › Échéancier » : échéancier par défaut (F-146), le solde reste calculé. */
export async function saveSchedule(input: {
  depositPercent: string;
  startPercent: string;
}): Promise<QuoteSettingsResult> {
  const parsed = paymentDefaultsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? fr.errors.generic };
  }
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("set_payment_defaults", {
    p_deposit_percent: parsed.data.depositPercent,
    p_start_percent: parsed.data.startPercent,
  });
  return error ? { ok: false, error: ruleError(error) } : { ok: true };
}

/** « Mes conditions › Paiement en plusieurs fois » (F-447, ADR 0609) : la base relit les droits. */
export async function saveInstallments(on: boolean): Promise<QuoteSettingsResult> {
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_set_installments", { p_on: on === true });
  return error ? { ok: false, error: ruleError(error) } : { ok: true };
}

/** « Mes conditions › Relances » (F-285) : délai (0 : aucune), avant la fin, mot ajouté. */
export async function saveReminders(input: {
  days: number;
  beforeEnd: boolean;
  message: string;
}): Promise<QuoteSettingsResult> {
  const parsed = quoteRemindersSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? fr.errors.generic };
  }
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_set_quote_reminders", {
    p_days: parsed.data.days,
    p_before_end: parsed.data.beforeEnd,
    p_message: parsed.data.message as string,
  });
  return error ? { ok: false, error: ruleError(error) } : { ok: true };
}

/** « Mon document » : modèle et couleur des prochains devis, factures, acomptes et avenants. */
export async function saveDocumentStyle(input: {
  template: string;
  color: string;
}): Promise<QuoteSettingsResult> {
  const parsed = documentStyleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.errors.generic };
  const { supabase, artisanId } = await requireTeamPermission("money");
  const { error } = await supabase.from("artisan_pricing_settings").upsert({
    artisan_id: artisanId,
    document_template: parsed.data.template,
    document_color: parsed.data.color,
  });
  return error ? { ok: false, error: fr.errors.generic } : { ok: true };
}

/**
 * Retenue de garantie par défaut (F-308, ADR 0500) : reprise en base par chaque nouveau devis ;
 * l'artisan la change ensuite devis par devis.
 */
export async function saveRetentionDefault(input: unknown): Promise<QuoteSettingsResult> {
  const parsed = retentionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fr.pro.quote.retention.invalid };
  const { supabase, artisanId } = await requireTeamPermission("money");
  const value = parsed.data;
  const { error } = await supabase.from("artisan_pricing_settings").upsert({
    artisan_id: artisanId,
    default_retention_mode: value?.mode ?? null,
    default_retention_percent: value?.mode === "retenue" ? value.percent : null,
  });
  return error ? { ok: false, error: fr.errors.generic } : { ok: true };
}
