"use server";

import { QUOTE_LINE_TYPES, QUOTE_UNITS } from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { loadQuoteSettingsView, type QuoteSettingsView } from "./quote-settings-view";
import { requireTeamPermission } from "./space";

export type QuoteSettingsResult = { ok: true } | { ok: false; error: string };

/** Relecture de « Mes réglages de devis » (mode appli) : patron et chef d'équipe (RLS). */
export async function refreshQuoteSettingsView(): Promise<QuoteSettingsView> {
  const { supabase } = await requireTeamPermission("money");
  return loadQuoteSettingsView(supabase);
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
