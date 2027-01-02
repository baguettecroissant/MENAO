"use server";

import { LEGAL_DOCUMENT_VERSIONS } from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { amendmentSignatureConsents } from "@/lib/amendments/view";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import { env } from "@/env";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

/**
 * Réponse du client à un avenant (lot 112 F1, F-295, ADR 0488) : signer (mêmes cases que le
 * devis, signature chez le prestataire) ou refuser. Particulier de MENAO par son compte, client
 * du carnet par le jeton du lien du devis signé ; la base vérifie l'un ou l'autre.
 */
const TOKEN = /^[0-9a-f]{64}$/;
const t = fr.clientAmendment;

const rpcError = (error: { code?: string; message: string }): FormState => ({
  error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
});

/** `token` : client du carnet (page du lien) ; sinon le particulier connecté. */
export async function startAmendmentSignature(
  target: { amendmentId: string; token?: string },
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!z.uuid().safeParse(target.amendmentId).success) return { error: fr.errors.generic };
  if (target.token !== undefined && !TOKEN.test(target.token)) return { error: fr.errors.generic };
  const names = amendmentSignatureConsents();
  const values: Record<string, string> = {
    ...Object.fromEntries(names.map((c) => [c, checkbox(formData, c) ? "on" : ""])),
    email: text(formData, "email") ?? "",
  };
  const missing = names.filter((c) => values[c] !== "on");
  if (missing.length) {
    return { fieldErrors: Object.fromEntries(missing.map((c) => [c, [t.checkAll]])), values };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "signature-create",
    {
      body: {
        amendmentId: target.amendmentId,
        ...(target.token ? { token: target.token, email: values.email || undefined } : {}),
        consents: {
          ...Object.fromEntries(names.map((c) => [c, true])),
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
    return { error: body?.message ?? fr.clientQuote.signature.unavailable, values };
  }
  redirect(data.url as AnyRoute);
}

export async function refuseAmendment(target: {
  amendmentId: string;
  token?: string;
}): Promise<FormState> {
  if (!z.uuid().safeParse(target.amendmentId).success) return { error: fr.errors.generic };
  const supabase = await createClient();
  if (target.token !== undefined) {
    if (!TOKEN.test(target.token)) return { error: fr.errors.generic };
    const { error } = await supabase.rpc("client_refuse_amendment", {
      p_token: target.token,
      p_id: target.amendmentId,
    });
    if (error) return rpcError(error);
    revalidatePath(`/devis/${target.token}`);
  } else {
    const { error } = await supabase.rpc("particulier_refuse_amendment", {
      p_id: target.amendmentId,
    });
    if (error) return rpcError(error);
    revalidatePath("/mon-espace", "layout");
  }
  return { success: t.refused };
}

/**
 * « Payer l'acompte » d'un avenant signé (lot 112 F2, F-296) : paiement Stripe Checkout ouvert
 * directement sur le compte de l'artisan (aucune commission MENAO), comme l'acompte du devis.
 * Particulier connecté seulement : le client du carnet n'a pas de paiement par le lien.
 */
export async function payAmendmentDeposit(amendmentId: string): Promise<FormState> {
  if (!z.uuid().safeParse(amendmentId).success) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ status: string; url?: string }>(
    "deposit-checkout",
    { body: { amendmentId, origin: env.NEXT_PUBLIC_SITE_URL } },
  );
  if (error || !data?.url) {
    const body =
      error instanceof FunctionsHttpError && error.context.status === 409
        ? ((await error.context.json().catch(() => null)) as { message?: string } | null)
        : null;
    // Paiements fermés jusqu'au lancement (ADR 0387).
    const closed = error instanceof FunctionsHttpError && error.context.status === 503;
    return { error: body?.message ?? (closed ? fr.launch.paymentsClosed : t.depositUnavailable) };
  }
  redirect(data.url as AnyRoute);
}
