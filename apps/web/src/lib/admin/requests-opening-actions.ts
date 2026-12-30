"use server";

import { parisMidnight } from "@menao/core";
import { revalidatePath, revalidateTag } from "next/cache";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { REQUESTS_OPENING_TAG } from "@/lib/launch";
import { requireAct } from "./guard";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Ouverture des demandes (lot 117, ADR 0501) : jour d'ouverture (minuit, heure de Paris) et code
 * SMS avant le premier envoi d'un particulier. La base refuse toute demande avant cette date.
 */
export async function saveRequestsOpening(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const t = fr.admin.requestsOpening;
  const day = text(formData, "day") ?? "";
  const sms = text(formData, "sms") === "on";
  const values = { day, sms: sms ? "on" : "" };
  if (!DAY.test(day)) return { fieldErrors: { day: [t.invalid] }, values };
  const { supabase } = await requireAct("reglages");
  const { error } = await supabase.rpc("admin_save_request_settings", {
    p_opens_at: parisMidnight(day).toISOString(),
    p_sms: sms,
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  revalidateTag(REQUESTS_OPENING_TAG, "max");
  revalidatePath("/admin/reglages");
  return { success: t.saved, values };
}
