import {
  LAUNCH_DRAFT_KEY,
  parseLaunchDraft,
  PROJECT_TEXT_MAX_LENGTH,
  type LaunchDraft,
} from "@menao/core";
import { launchAlertSchema, type LaunchAlertInput } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { kv } from "./kv";
import { launchPushToken } from "./push";
import { supabase } from "./supabase";

/** Le trousseau du téléphone garde de petites valeurs : le texte gardé est raccourci au besoin. */
const DRAFT_TEXT_MAX = Math.min(PROJECT_TEXT_MAX_LENGTH, 1500);

/**
 * Projet décrit avant l'ouverture des demandes (F-244, ADR 0442) : gardé sur le téléphone, jamais
 * envoyé aux artisans ni à MENAO, repris dans la saisie le jour de l'ouverture.
 */
export async function keepLaunchDraft(draft: LaunchDraft): Promise<void> {
  const text = draft.text.trim().slice(0, DRAFT_TEXT_MAX);
  if (!text) return;
  await kv.set(LAUNCH_DRAFT_KEY, JSON.stringify({ ...draft, text }));
}

export async function loadLaunchDraft(): Promise<LaunchDraft | null> {
  return parseLaunchDraft(await kv.get(LAUNCH_DRAFT_KEY));
}

export async function forgetLaunchDraft(): Promise<void> {
  await kv.remove(LAUNCH_DRAFT_KEY);
}

export type LaunchAlertOutcome =
  | { ok: true }
  | { ok: false; fieldErrors?: Partial<Record<"email" | "emailConsent", string>>; error?: string };

/**
 * « Me prévenir à l'ouverture » : la notification (autorisation demandée au téléphone) et/ou
 * l'e-mail, avec la case d'accord. Une notification refusée par le téléphone n'empêche pas
 * l'e-mail ; sans aucun des deux, rien n'est envoyé.
 */
export async function subscribeLaunchAlert(
  input: LaunchAlertInput,
): Promise<LaunchAlertOutcome & { pushDenied?: boolean }> {
  const parsed = launchAlertSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<"email" | "emailConsent", string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if ((key === "email" || key === "emailConsent") && !fieldErrors[key])
        fieldErrors[key] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const { email, emailConsent, push } = parsed.data;
  const device = push ? await launchPushToken() : null;
  const pushDenied = push && typeof device === "string";
  const token = device && typeof device === "object" ? device : null;
  if (!email && !token) return { ok: false, pushDenied, error: fr.launch.alertPushDenied };
  const { error } = await supabase.rpc("subscribe_launch_alert", {
    ...(email ? { p_email: email, p_email_consent: emailConsent } : {}),
    ...(token ? { p_push_token: token.token, p_platform: token.platform } : {}),
  });
  if (error) return { ok: false, pushDenied, error: fr.launch.alertFailed };
  return { ok: true, pushDenied };
}
