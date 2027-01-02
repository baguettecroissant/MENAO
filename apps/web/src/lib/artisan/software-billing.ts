import "server-only";

import type { Database } from "@menao/db";
import { FunctionsHttpError, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/env";

/** Réponse de billing-software (F-515, ADR 0674). */
export type SoftwareBillingReply = {
  status: string;
  clientSecret?: string;
  publishableKey?: string;
  url?: string;
};

export async function callSoftwareBilling(
  supabase: SupabaseClient<Database>,
  body: Record<string, unknown>,
): Promise<SoftwareBillingReply> {
  const { data, error } = await supabase.functions.invoke<SoftwareBillingReply>(
    "billing-software",
    { method: "POST", body: { ...body, origin: env.NEXT_PUBLIC_SITE_URL } },
  );
  if (data?.status) return data;
  if (error instanceof FunctionsHttpError) {
    const reply = (await error.context.json().catch(() => null)) as SoftwareBillingReply | null;
    if (typeof reply?.status === "string") return reply;
  }
  return { status: "unavailable" };
}

/** Formulaire de paiement ; un SIRET resté sans réponse de l'INSEE est revérifié une fois. */
export async function startSoftwareCheckout(
  supabase: SupabaseClient<Database>,
  options: string[],
): Promise<SoftwareBillingReply> {
  const first = await callSoftwareBilling(supabase, { action: "start", options });
  if (first.status !== "siret_unverified") return first;
  await supabase.functions.invoke("sirene-check", { method: "POST" }).catch(() => null);
  return callSoftwareBilling(supabase, { action: "start", options });
}

/** Paiement terminé chez Stripe : vrai si l'espace est ouvert. */
export async function confirmSoftwarePayment(
  supabase: SupabaseClient<Database>,
  session: string,
): Promise<boolean> {
  return (await callSoftwareBilling(supabase, { action: "confirm", session })).status === "ok";
}
