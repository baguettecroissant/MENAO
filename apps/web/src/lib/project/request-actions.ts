"use server";

import {
  LEGAL_DOCUMENT_VERSIONS,
  SIGNUP_REQUIRED_DOCUMENTS,
  isOAuthProvider,
  roleFromAppMetadata,
  signupPending,
} from "@menao/core";
import {
  artisanSelectionSchema,
  encodeLotSelection,
  lotSelectionSchema,
  phoneCodeSchema,
  requestFormSchema,
  requestLastNameSchema,
  signInSchema,
  signUpSchema,
  type LotSelection,
} from "@menao/validation";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { confirmUrlFor } from "@/lib/auth/confirm-url";
import { authErrorMessage } from "@/lib/auth/errors";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import { redirectToProvider } from "@/lib/auth/oauth";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { preparedRequestPath, sendPagePath } from "./paths";

const t = fr.search.request;

/** Artisans choisis ; un chantier à plusieurs métiers ajoute ceux de ses lots (ADR 0170). */
export type RequestContext = { projectId: string; artisanIds: string[]; lots?: LotSelection };

function parseContext(ctx: RequestContext) {
  const projectId = z.uuid().safeParse(ctx.projectId);
  const lots = lotSelectionSchema.safeParse(encodeLotSelection(ctx.lots ?? []));
  if (!projectId.success || !lots.success) return null;
  if (lots.data.some((lot) => lot.projectId === projectId.data)) return null;
  // Seuls des artisans des autres métiers peuvent être choisis (aucun pour le métier principal).
  if (ctx.artisanIds.length === 0 && lots.data.length > 0) {
    return { projectId: projectId.data, artisanIds: [], lots: lots.data };
  }
  const artisans = artisanSelectionSchema.safeParse(ctx.artisanIds);
  return artisans.success
    ? { projectId: projectId.data, artisanIds: artisans.data, lots: lots.data }
    : null;
}

/** Création du compte particulier ; le lien de confirmation ramène à `next`. */
async function createParticulierAccount(formData: FormData, next: () => Promise<string | null>) {
  const values = {
    firstName: text(formData, "firstName") ?? "",
    lastName: text(formData, "lastName") ?? "",
    phone: text(formData, "phone") ?? "",
    email: text(formData, "email") ?? "",
  };
  const parsed = signUpSchema.safeParse({
    ...values,
    password: text(formData, "password") ?? "",
    acceptTerms: checkbox(formData, "acceptTerms"),
    marketingOptIn: checkbox(formData, "marketingOptIn"),
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };

  const target = await next();
  if (!target) return { error: t.transferError, values };

  const input = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: confirmUrlFor(target),
      data: {
        first_name: input.firstName,
        last_name: input.lastName,
        phone: input.phone ?? null,
        marketing_opt_in: input.marketingOptIn,
        legal: Object.fromEntries(
          SIGNUP_REQUIRED_DOCUMENTS.map((doc) => [doc, LEGAL_DOCUMENT_VERSIONS[doc]]),
        ),
      },
    },
  });
  if (error) return { error: authErrorMessage(error), values };
  return { success: t.checkEmail };
}

/** Connexion d'un compte particulier existant ; null si refusée (erreur dans `state`). */
async function signInParticulier(formData: FormData) {
  const values = { email: text(formData, "email") ?? "" };
  const parsed = signInSchema.safeParse({ ...values, password: text(formData, "password") ?? "" });
  if (!parsed.success) {
    return { state: { fieldErrors: z.flattenError(parsed.error).fieldErrors, values } };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { state: { error: authErrorMessage(error), values } };
  if (roleFromAppMetadata(data.user.app_metadata) !== "particulier") {
    return { state: { error: t.notParticulier, values } };
  }
  return { supabase, user: data.user, values };
}

/**
 * F-08 : création du compte au moment de la demande. Le projet appartient à la session anonyme :
 * un jeton de transfert, joint au lien de confirmation, le rattachera au nouveau compte.
 */
export async function signUpForRequest(
  ctx: RequestContext,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = parseContext(ctx);
  if (!context) return { error: fr.errors.generic };
  return createParticulierAccount(formData, async () => {
    const supabase = await createClient();
    const { data: token, error } = await supabase.rpc("create_project_transfer", {
      p_project_id: context.projectId,
    });
    if (error || !token) return null;
    return sendPagePath(context.projectId, context.artisanIds, token, context.lots);
  });
}

/**
 * « Continuer avec Google / Apple » au moment de la demande (ADR 0108) : comme pour l'inscription
 * par e-mail, un jeton de transfert rattachera le projet de la session anonyme au compte, à
 * l'arrivée sur la page d'envoi (après « Finaliser mon compte » pour un nouveau compte).
 */
export async function continueWithProviderForRequest(
  ctx: RequestContext,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = parseContext(ctx);
  const provider = text(formData, "provider");
  if (!context || !isOAuthProvider(provider)) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("create_project_transfer", {
    p_project_id: context.projectId,
  });
  if (error || !token) return { error: t.transferError };
  return redirectToProvider(
    provider,
    sendPagePath(context.projectId, context.artisanIds, token, context.lots),
  );
}

/** Connexion à un compte existant : le projet de la session anonyme lui est rattaché. */
export async function signInForRequest(
  ctx: RequestContext,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = parseContext(ctx);
  if (!context) return { error: fr.errors.generic };
  const values = { email: text(formData, "email") ?? "" };
  const anonymous = await createClient();
  const { data: token } = await anonymous.rpc("create_project_transfer", {
    p_project_id: context.projectId,
  });
  if (!token) return { error: t.transferError, values };

  const signedIn = await signInParticulier(formData);
  if (!signedIn.supabase) return signedIn.state;
  const { supabase, user } = signedIn;
  const { error: claimError } = await supabase.rpc("claim_project", { p_token: token });
  if (claimError) return { error: t.transferError, values };
  const target = sendPagePath(context.projectId, context.artisanIds, undefined, context.lots);
  // Compte Google ou Apple à finaliser (ADR 0108) : CGU d'abord, puis la page d'envoi.
  if (signupPending(user.app_metadata)) {
    redirect(`/finaliser-compte?next=${encodeURIComponent(target)}` as AnyRoute);
  }
  redirect(target as AnyRoute);
}

/**
 * Demande préparée au téléphone par Manon (F-77, ADR 0227) : le jeton de transfert vient de
 * l'e-mail. Après inscription ou connexion, la page du lien rattache le projet au compte.
 */
const PREPARED_TOKEN = /^[0-9a-f]{64}$/;

export async function signUpForPreparedRequest(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!PREPARED_TOKEN.test(token)) return { error: fr.errors.generic };
  return createParticulierAccount(formData, async () => preparedRequestPath(token));
}

export async function signInForPreparedRequest(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!PREPARED_TOKEN.test(token)) return { error: fr.errors.generic };
  const signedIn = await signInParticulier(formData);
  if (!signedIn.supabase) return signedIn.state;
  redirect(preparedRequestPath(token) as AnyRoute);
}

export async function continueWithProviderForPreparedRequest(
  token: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const provider = text(formData, "provider");
  if (!PREPARED_TOKEN.test(token) || !isOAuthProvider(provider))
    return { error: fr.errors.generic };
  return redirectToProvider(provider, preparedRequestPath(token));
}

/** F-11 : envoi aux artisans choisis (règles et éligibilité vérifiées en base). */
export async function sendRequest(
  ctx: RequestContext,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = parseContext(ctx);
  if (!context) return { error: fr.errors.generic };
  // Demandes fermées jusqu'à la date d'ouverture (ADR 0387, 0501) : la base refuse l'envoi et
  // renvoie la date dans son message.
  const values = {
    message: text(formData, "message") ?? "",
    phone: text(formData, "phone") ?? "",
    callbackMode: text(formData, "callbackMode") ?? "des_que_possible",
    callbackFrom: text(formData, "callbackFrom") ?? "",
    callbackTo: text(formData, "callbackTo") ?? "",
  };
  const parsed = requestFormSchema.safeParse(values);
  // Nom absent après l'inscription allégée de l'application (F-244) : demandé avec la demande, il
  // figure sur les devis.
  const askLastName = formData.get("askLastName") === "1";
  const lastNameValue = text(formData, "lastName") ?? "";
  // Tout ce qui est saisi revient avec une erreur, nom compris (F-491).
  const typed = { ...values, lastName: lastNameValue };
  const lastName = askLastName ? requestLastNameSchema.safeParse(lastNameValue) : null;
  if (!parsed.success || (lastName && !lastName.success)) {
    return {
      fieldErrors: {
        ...(parsed.success ? {} : z.flattenError(parsed.error).fieldErrors),
        ...(lastName && !lastName.success
          ? { lastName: lastName.error.issues.map((issue) => issue.message) }
          : {}),
      },
      values: typed,
    };
  }
  const r = parsed.data;

  const supabase = await createClient();
  // Code SMS (lot 117, ADR 0501) : renvoi d'un code, ou code saisi avant de renvoyer la demande.
  const codeState = (extra: FormState) => ({
    ...extra,
    values: { ...typed, codeSentTo: r.phone },
  });
  if (formData.get("resend") === "1") {
    const sent = await sendPhoneCode(supabase, r.phone);
    return codeState(
      sent.error ? { error: sent.error } : { success: fr.search.request.codeResent },
    );
  }
  const codeValue = text(formData, "code");
  if (codeValue !== undefined) {
    const code = phoneCodeSchema.safeParse(codeValue);
    if (!code.success) {
      return codeState({ fieldErrors: { code: [fr.search.request.codeInvalid] } });
    }
    const { data: verdict, error: codeError } = await supabase.rpc("verify_phone_code", {
      p_phone: r.phone,
      p_code: code.data,
    });
    if (codeError) return codeState({ error: fr.errors.generic });
    if (verdict === "faux") {
      return codeState({ fieldErrors: { code: [fr.search.request.codeWrong] } });
    }
    if (verdict !== "ok") return codeState({ error: fr.search.request.codeExpired });
  }
  if (lastName?.success) {
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims.sub;
    if (!userId) return { error: fr.errors.generic, values: typed };
    const { error: nameError } = await supabase
      .from("profiles")
      .update({ last_name: lastName.data })
      .eq("user_id", userId);
    if (nameError) return { error: fr.errors.generic, values: typed };
  }
  const contact = {
    p_message: r.message,
    p_phone: r.phone,
    p_callback_mode: r.callbackMode,
    // Les types générés ne marquent pas ces paramètres comme pouvant être nuls.
    p_callback_from: r.callbackFrom as string,
    p_callback_to: r.callbackTo as string,
  };
  // Plusieurs métiers (ADR 0170) : un seul envoi, tout ou rien.
  const { error } =
    context.lots.length === 0
      ? await supabase.rpc("send_project_requests", {
          p_project_id: context.projectId,
          p_artisan_ids: context.artisanIds,
          ...contact,
        })
      : await supabase.rpc("send_chantier_requests", {
          p_project_id: context.projectId,
          p_selections: [
            ...(context.artisanIds.length
              ? [{ project_id: context.projectId, artisan_ids: context.artisanIds }]
              : []),
            ...context.lots.map((lot) => ({
              project_id: lot.projectId,
              artisan_ids: lot.artisanIds,
            })),
          ],
          ...contact,
        });
  if (error?.hint === "telephone_a_verifier") {
    // Premier envoi avec ce numéro : code par SMS, la demande part après confirmation.
    const sent = await sendPhoneCode(supabase, r.phone);
    if (sent.error) return { error: sent.error, values: typed };
    return codeState({});
  }
  if (error) {
    return { error: error.code === "22023" ? error.message : fr.errors.generic, values: typed };
  }
  const sent = new URLSearchParams(context.lots.map((lot) => ["lot", lot.projectId]));
  redirect(
    `/recherche/${context.projectId}/envoyee${context.lots.length ? `?${sent}` : ""}` as AnyRoute,
  );
}

/**
 * Envoie un code de confirmation par SMS (fonction phone-verify, lot 117, ADR 0501) : portables
 * français seulement, limites par numéro et par compte vérifiées en base.
 */
async function sendPhoneCode(
  supabase: Awaited<ReturnType<typeof createClient>>,
  phone: string,
): Promise<{ error?: string }> {
  const { data, error } = await supabase.functions.invoke<{ status?: string; error?: string }>(
    "phone-verify",
    { body: { phone } },
  );
  if (!error)
    return data?.status === "envoye" || data?.status === "deja_verifie"
      ? {}
      : { error: fr.errors.generic };
  // Message de la base (numéro, délai, limite du jour) renvoyé par la fonction.
  const body: unknown =
    "context" in error && error.context instanceof Response
      ? await error.context.json().catch(() => null)
      : null;
  const message =
    body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : null;
  return { error: message ?? fr.errors.generic };
}
