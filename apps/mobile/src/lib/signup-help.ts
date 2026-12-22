import type { GuideStepKey, HelpChannel } from "@menao/core";
import { helpStateSchema, proCallbackSchema, type HelpState } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { sqlError } from "./functions";
import { supabase } from "./supabase";

/**
 * « Besoin d'aide ? » (F-338, ADR 0521), comme sur le site : tout se décide en base (créneaux
 * libres, une seule demande ouverte, alertes) ; l'application affiche l'état qu'elle renvoie.
 */
export type HelpResult = { state: HelpState } | { error: string };

function read(data: unknown): HelpState | null {
  const parsed = helpStateSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function loadHelp(): Promise<HelpState | null> {
  const { data, error } = await supabase.rpc("my_help");
  return error ? null : read(data);
}

export async function sendHelp(request: {
  channel: HelpChannel;
  step: GuideStepKey | null;
  phone: string | null;
  at: string | null;
}): Promise<HelpResult> {
  const { data, error } = await supabase.rpc("request_help", {
    p_channel: request.channel,
    ...(request.step ? { p_step: request.step } : {}),
    ...(request.phone ? { p_phone: request.phone } : {}),
    ...(request.at ? { p_at: request.at } : {}),
  });
  if (error) return { error: sqlError(error) };
  const state = read(data);
  return state ? { state } : { error: fr.proSignupHelp.failed };
}

export async function dropHelp(): Promise<HelpResult> {
  const { data, error } = await supabase.rpc("cancel_help");
  const state = error ? null : read(data);
  return state ? { state } : { error: fr.errors.generic };
}

export type CallbackField = "first_name" | "phone" | "email" | "consent";

/** Sans compte : la demande arrive dans « À appeler » avec les coordonnées laissées. */
export async function requestCallback(
  values: Record<"first_name" | "phone" | "email", string> & { consent: boolean },
): Promise<{ errors?: Partial<Record<CallbackField, string>>; failure?: string }> {
  const parsed = proCallbackSchema.safeParse({ ...values, trade: "", city: "" });
  if (!parsed.success) {
    const errors: Partial<Record<CallbackField, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as CallbackField;
      errors[field] ??= issue.message;
    }
    return { errors };
  }
  const { error } = await supabase.rpc("request_pro_callback", {
    p_first_name: parsed.data.first_name,
    p_phone: parsed.data.phone,
    p_email: parsed.data.email,
  });
  return error ? { failure: sqlError(error) } : {};
}

/** Étape du parcours guidé pour un écran de l'application (même ordre que `guideHref`). */
export function helpStepForScreen(pathname: string, type: string | undefined): GuideStepKey | null {
  if (pathname === "/pro-document") {
    if (type === "kbis" || type === "identite") return type;
    return type ? "attestations" : null;
  }
  return SCREEN_STEPS[pathname] ?? null;
}

const SCREEN_STEPS: Record<string, GuideStepKey> = {
  "/pro-entreprise": "entreprise",
  "/pro-metiers": "metiers",
  "/pro-zone": "zone",
  "/pro-charte": "charte",
  "/pro-profil-public": "profil",
  "/pro-documents": "attestations",
  "/pro-assureur": "attestations",
  "/pro-paiements": "paiements",
};
