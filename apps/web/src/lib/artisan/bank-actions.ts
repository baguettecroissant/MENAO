"use server";

import { ibanSchema } from "@menao/validation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";

/**
 * IBAN facultatif du responsable (F-298, lot 113, ADR 0491) : vérifié ici (format et clé), puis
 * par la base (artisan_set_iban, responsable seulement). Vide : retiré.
 */
export async function saveIban(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { iban: text(formData, "iban") ?? "" };
  const parsed = z.object({ iban: ibanSchema }).safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_set_iban", { p_iban: parsed.data.iban ?? "" });
  if (error) {
    return {
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
      values,
    };
  }
  revalidatePath("/pro/entreprise");
  return {
    success: parsed.data.iban ? fr.pro.company.money.ibanSaved : fr.pro.company.money.ibanRemoved,
  };
}
