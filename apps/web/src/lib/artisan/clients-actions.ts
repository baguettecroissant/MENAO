"use server";

import {
  clientChantierSchema,
  clientFormSchema,
  clientRpcPayload,
  quoteRemindersSchema,
  type ClientChantierInput,
  type ClientFormInput,
} from "@menao/validation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";

/**
 * Carnet de clients et devis « Mon client » (F-285, ADR 0480) : la base vérifie l'entreprise, la
 * formule (clients pros) et l'état du devis ; ses messages de règle sont affichés tels quels.
 */
type Result<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error?: string; fieldErrors?: Record<string, string[] | undefined> };

const ruleError = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic;

export async function saveClient(
  clientId: string | null,
  input: ClientFormInput,
): Promise<Result<{ id: string }>> {
  if (clientId !== null && !z.uuid().safeParse(clientId).success) {
    return { ok: false, error: fr.errors.generic };
  }
  const parsed = clientFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("artisan_save_client", {
    p_client_id: clientId as string,
    p_client: clientRpcPayload(parsed.data),
  });
  if (error || !data) return { ok: false, error: error ? ruleError(error) : fr.errors.generic };
  return { ok: true, id: data };
}

export async function archiveClient(clientId: string, archived: boolean): Promise<Result> {
  if (!z.uuid().safeParse(clientId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_archive_client", {
    p_client_id: clientId,
    p_archived: archived,
  });
  return error ? { ok: false, error: ruleError(error) } : { ok: true };
}

/** Chantier pour un client du carnet, à l'étape du devis : l'éditeur s'ouvre ensuite. */
export async function createClientChantier(
  clientId: string,
  input: ClientChantierInput,
): Promise<Result<{ chantierId: string }>> {
  if (!z.uuid().safeParse(clientId).success) return { ok: false, error: fr.errors.generic };
  const parsed = clientChantierSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("artisan_create_client_chantier", {
    p_client_id: clientId,
    p_title: parsed.data.title,
    p_adresse: parsed.data.adresse ?? undefined,
    p_code_postal: parsed.data.codePostal ?? undefined,
    p_ville_nom: parsed.data.villeNom ?? undefined,
  });
  if (error || !data) return { ok: false, error: error ? ruleError(error) : fr.errors.generic };
  return { ok: true, chantierId: data };
}

/** Adresse du lien du devis, à copier ou à partager (SMS, WhatsApp…). */
export async function quoteLinkUrl(quoteId: string): Promise<Result<{ url: string }>> {
  if (!z.uuid().safeParse(quoteId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("artisan_quote_link", { p_quote_id: quoteId });
  if (error || !data) return { ok: false, error: error ? ruleError(error) : fr.errors.generic };
  return { ok: true, url: `${env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}/devis/${data}` };
}

export async function resendQuoteEmail(quoteId: string): Promise<Result> {
  if (!z.uuid().safeParse(quoteId).success) return { ok: false, error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_resend_quote_email", { p_quote_id: quoteId });
  return error ? { ok: false, error: ruleError(error) } : { ok: true };
}

/** Relances des devis sans réponse (réglages de devis). */
export async function saveQuoteReminders(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    days: text(formData, "days") ?? "",
    message: text(formData, "message") ?? "",
    beforeEnd: checkbox(formData, "beforeEnd") ? "on" : "",
  };
  const parsed = quoteRemindersSchema.safeParse({
    days: values.days,
    beforeEnd: values.beforeEnd === "on",
    message: values.message,
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("artisan_set_quote_reminders", {
    p_days: parsed.data.days,
    p_before_end: parsed.data.beforeEnd,
    p_message: parsed.data.message as string,
  });
  if (error) return { error: ruleError(error), values };
  revalidatePath("/pro/devis/reglages");
  return { success: fr.pro.clients.reminders.saved, values };
}
