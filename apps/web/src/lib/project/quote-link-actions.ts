"use server";

import { LEGAL_DOCUMENT_VERSIONS, LINK_SIGNATURE_CONSENTS } from "@menao/core";
import {
  linkSignatureConsentsSchema,
  quoteRevisionSchema,
  refuseQuoteSchema,
} from "@menao/validation";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

/**
 * Réponses du client de l'artisan à un devis reçu par lien, sans compte (F-285, ADR 0480). Le
 * jeton du lien est le seul droit : les fonctions client_* de la base en vérifient la validité.
 */
const TOKEN = /^[0-9a-f]{64}$/;
const t = fr.clientQuote;

const rpcError = (error: { code?: string; message: string }): FormState => ({
  error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
});

/** Ouverture comptée une fois la page affichée dans le navigateur (pas par les aperçus de lien). */
export async function markQuoteLinkOpened(token: string): Promise<void> {
  if (!TOKEN.test(token)) return;
  const supabase = await createClient();
  await supabase.rpc("client_quote_opened", { p_token: token });
}

export async function refuseQuoteByLink(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!TOKEN.test(token)) return { error: fr.errors.generic };
  const values = {
    reason: text(formData, "reason") ?? "",
    comment: text(formData, "comment") ?? "",
  };
  const parsed = refuseQuoteSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("client_refuse_quote", {
    p_token: token,
    p_reason: parsed.data.reason,
    p_comment: parsed.data.comment,
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath(`/devis/${token}`);
  return { success: t.refusal.done };
}

export async function requestRevisionByLink(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!TOKEN.test(token)) return { error: fr.errors.generic };
  const values = { message: text(formData, "message") ?? "" };
  const parsed = quoteRevisionSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("client_request_quote_revision", {
    p_token: token,
    p_message: parsed.data.message,
  });
  if (error) return { ...rpcError(error), values };
  revalidatePath(`/devis/${token}`);
  return { success: t.revision.done };
}

/** Cases cochées, adresse e-mail si le carnet n'en a pas, puis signature chez le prestataire. */
export async function startSignatureByLink(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!TOKEN.test(token)) return { error: fr.errors.generic };
  const checked = Object.fromEntries(
    LINK_SIGNATURE_CONSENTS.map((c) => [c, checkbox(formData, c)]),
  );
  const email = text(formData, "email") ?? "";
  const values = {
    ...Object.fromEntries(LINK_SIGNATURE_CONSENTS.map((c) => [c, checked[c] ? "on" : ""])),
    email,
  };
  const parsed = linkSignatureConsentsSchema.safeParse(checked);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        token,
        email: email || undefined,
        consents: {
          ...parsed.data,
          versions: { confidentialite: LEGAL_DOCUMENT_VERSIONS.confidentialite },
        },
      },
    },
  );
  if (error || !data?.url) {
    const body =
      error instanceof FunctionsHttpError && error.context.status === 409
        ? ((await error.context.json().catch(() => null)) as { message?: string } | null)
        : null;
    return { error: body?.message ?? t.signature.unavailable, values };
  }
  redirect(data.url as AnyRoute);
}
