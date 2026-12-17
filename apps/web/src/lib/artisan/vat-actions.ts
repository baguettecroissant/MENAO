"use server";

import { vatSettingsSchema } from "@menao/validation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";

/**
 * « Ma TVA et mes factures » (lot 118, F-311, ADR 0502) : régime, option sur les débits,
 * immatriculation et capital social. Vérifiés ici, puis par la base (save_vat_settings,
 * responsable de l'entreprise seulement), dont les messages s'affichent tels quels.
 */
export async function saveVatSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    regime: text(formData, "regime") ?? "",
    debits: text(formData, "debits") ?? "",
    immatriculation: text(formData, "immatriculation") ?? "",
    capital: text(formData, "capital") ?? "",
  };
  const parsed = vatSettingsSchema.safeParse({ ...values, debits: values.debits === "on" });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_vat_settings", {
    p_regime: parsed.data.regime,
    p_debits: parsed.data.debits,
    p_immatriculation: parsed.data.immatriculation ?? undefined,
    p_capital_cents: parsed.data.capital ?? undefined,
  });
  if (error) {
    return {
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
      values,
    };
  }
  revalidatePath("/pro/entreprise");
  revalidatePath("/pro/argent");
  return { success: fr.pro.company.vat.saved };
}
