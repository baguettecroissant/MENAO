"use server";

import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import type { FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

/**
 * Payer depuis le lien du devis, sans compte (F-298, lot 113, ADR 0491). Le jeton du lien est le
 * seul droit : la base choisit la somme due et en calcule le montant ; la page n'envoie rien
 * d'autre que le jeton.
 */
const TOKEN = /^[0-9a-f]{64}$/;
const t = fr.linkPayment;

/** « Payer par carte » ou en plusieurs fois (F-447) : Stripe Checkout de l'artisan (link-checkout). */
export async function payByLink(token: string, installments: boolean): Promise<FormState> {
  if (!TOKEN.test(token)) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "link-checkout",
    { body: { token, installments, origin: env.NEXT_PUBLIC_SITE_URL } },
  );
  if (error || !data?.url) {
    const body =
      error instanceof FunctionsHttpError && error.context.status === 409
        ? ((await error.context.json().catch(() => null)) as { message?: string } | null)
        : null;
    // Paiements fermés jusqu'au lancement (ADR 0387).
    const closed = error instanceof FunctionsHttpError && error.context.status === 503;
    return { error: body?.message ?? (closed ? fr.launch.paymentsClosed : t.unavailable) };
  }
  redirect(data.url as AnyRoute);
}

/** « J'ai fait le virement » : une annonce par somme due, l'artisan confirme ; rien n'est payé. */
export async function announceTransferByLink(token: string): Promise<FormState> {
  if (!TOKEN.test(token)) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("client_announce_transfer", { p_token: token });
  if (error) {
    return {
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
    };
  }
  revalidatePath(`/devis/${token}`);
  return {};
}

/**
 * « Signaler une réserve » (lot 114, F-299) : la retenue de garantie reste bloquée, les relances
 * s'arrêtent et l'artisan est prévenu. Le texte est contrôlé par la base (3 à 1 000 caractères).
 */
export async function reportReserveByLink(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!TOKEN.test(token)) return { error: fr.errors.generic };
  const text = String(formData.get("reserve") ?? "").trim();
  const supabase = await createClient();
  const { error } = await supabase.rpc("client_report_retention_reserve", {
    p_token: token,
    p_text: text,
  });
  if (error) {
    return {
      error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
      values: { reserve: text },
    };
  }
  revalidatePath(`/devis/${token}`);
  return {};
}
