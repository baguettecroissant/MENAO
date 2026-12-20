"use server";

import {
  SECRETARY_SPOKEN_NAME_MAX,
  SECRETARY_VOICE_KEYS,
  isForwardMode,
  parseSecretaryLine,
  parseSecretaryVoiceOverride,
  phoneToE164,
  secretaryGreetingToSave,
  secretaryVoice,
  type SecretaryLine,
} from "@menao/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { VoiceSession } from "@/components/assistant/voice-call";
import { fr } from "@/i18n/fr";
import { checkbox, text, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";

const t = fr.pro.onboarding.plans.secretary;
// Rubrique Secrétaire (ADR 0244) et Ma formule (minutes).
const PATHS = ["/pro/secretaire", "/pro/onboarding/formule", "/pro/entreprise/formule"];

/** Appel d'essai de la secrétaire (ADR 0232) : jeton et contexte préparés par voice-session. */
export async function prepareSecretaryCall(): Promise<VoiceSession> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("voice-session", { method: "POST" });
  if (!error && data?.status === "ok" && data.variables && typeof data.variables === "object") {
    return {
      variables: data.variables as Record<string, string>,
      voice: parseSecretaryVoiceOverride(data.voice),
    };
  }
  let status: string | undefined;
  try {
    const body = (await (error as { context?: Response } | null)?.context?.json?.()) as
      { status?: string } | undefined;
    status = body?.status;
  } catch {
    status = undefined;
  }
  return { error: t.errors[status ?? ""] ?? t.errors.generic ?? fr.errors.generic };
}

const settingsSchema = z.object({
  displayName: z.string().max(80),
  visitMinutes: z.coerce
    .number()
    .pipe(z.union([z.literal(30), z.literal(60), z.literal(90), z.literal(120)])),
  instructions: z.string().max(600),
  // Voix de la secrétaire (F-273) ; absente : la voix déjà choisie est gardée.
  voice: z.enum(SECRETARY_VOICE_KEYS).or(z.literal("")),
  greeting: z.string().max(400),
  urgentPhone: z.string().max(40),
  spokenName: z.string().max(SECRETARY_SPOKEN_NAME_MAX),
});

export async function saveSecretarySettings(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    displayName: text(formData, "displayName") ?? "",
    visitMinutes: text(formData, "visitMinutes") ?? "60",
    instructions: text(formData, "instructions") ?? "",
    voice: text(formData, "voice") ?? "",
    greeting: text(formData, "greeting") ?? "",
    urgentPhone: text(formData, "urgentPhone") ?? "",
    spokenName: text(formData, "spokenName") ?? "",
  };
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) return { error: fr.errors.generic, values };
  // Lot 4 (F-277, ADR 0473) : la phrase par défaut n'est pas gardée (elle suit le nom et la voix) ;
  // portable des urgences relu en E.164, vide pour reprendre la ligne branchée, absent s'il n'est
  // pas affiché (urgences coupées) : gardé.
  const company = parsed.data.displayName.trim() || (text(formData, "company") ?? "");
  const greeting = secretaryGreetingToSave(
    parsed.data.greeting,
    company,
    secretaryVoice(parsed.data.voice).name,
  );
  const rawPhone = text(formData, "urgentPhone");
  let urgentPhone: string | undefined;
  if (rawPhone !== undefined) {
    urgentPhone = rawPhone.trim() ? (phoneToE164(rawPhone) ?? "invalide") : "";
    if (urgentPhone === "invalide") return { error: t.urgentPhoneInvalid, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_secretary_settings", {
    p_display_name: parsed.data.displayName,
    p_can_book: checkbox(formData, "canBook"),
    p_visit_minutes: parsed.data.visitMinutes,
    p_instructions: parsed.data.instructions,
    p_voice: parsed.data.voice || undefined,
    p_greeting: greeting ?? "",
    p_transfer_urgent: checkbox(formData, "transferUrgent"),
    p_urgent_phone: urgentPhone,
    p_sms_caller: checkbox(formData, "smsCaller"),
    p_screen_spam: checkbox(formData, "screenSpam"),
    p_announce_closed: checkbox(formData, "announceClosed"),
    // F-279 : vide, le nom affiché est lu (sans « & » ni signe lu de travers).
    p_spoken_name: parsed.data.spokenName.trim(),
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  for (const path of PATHS) revalidatePath(path);
  return { success: t.saved };
}

// ---------------------------------------------------------------------------
// « Brancher ma ligne » (F-275, ADR 0471)
// ---------------------------------------------------------------------------

const tl = fr.pro.secretaryPage.line;
const LINE_PATHS = [...PATHS, "/pro/secretaire/brancher"];

/** Pause de la secrétaire (bouton de l'en-tête) : `paused` vaut « oui » ou « non ». */
export async function setSecretaryPaused(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("secretary_set_paused", {
    p_paused: text(formData, "paused") === "oui",
  });
  if (error) return { error: fr.errors.generic };
  for (const path of PATHS) revalidatePath(path);
  return {};
}

/** Branchement : ligne (relue en E.164) et mode ; renvoie le numéro MENAO à composer. */
export async function setupSecretaryLine(
  line: string,
  mode: string,
): Promise<{ target: string } | { error: string }> {
  const e164 = phoneToE164(line);
  if (!e164) return { error: tl.lineInvalid };
  if (!isForwardMode(mode)) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("secretary_line_setup", {
    p_line: e164,
    p_mode: mode,
  });
  if (error || !data) {
    return { error: error?.code === "22023" ? error.message : fr.errors.generic };
  }
  // La page du parcours n'est pas relue : elle passe à l'étape suivante sur place.
  for (const path of PATHS) revalidatePath(path);
  return { target: data };
}

/** Débranchement, après le code d'annulation composé par l'artisan. */
export async function disconnectSecretaryLine(): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("secretary_line_disconnect");
  if (error) return { error: fr.errors.generic };
  for (const path of LINE_PATHS) revalidatePath(path);
  return {};
}

/** Ligne relue pendant la vérification (toutes les 2,5 s). */
export async function readSecretaryLine(): Promise<SecretaryLine | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_secretary_line");
  return error ? null : parseSecretaryLine(data);
}

/** Vérification terminée : la rubrique relit la ligne (« Branchée et vérifiée le … »). */
export async function refreshSecretaryLine(): Promise<void> {
  for (const path of PATHS) revalidatePath(path);
}

/** Lance l'appel de vérification (Edge Function secretary-line-check). */
export async function startSecretaryLineCheck(): Promise<
  { startedAt: string } | { error: string }
> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("secretary-line-check", {
    method: "POST",
  });
  if (!error && data?.status === "ok" && typeof data.startedAt === "string") {
    return { startedAt: data.startedAt };
  }
  let status: string | undefined;
  try {
    const body = (await (error as { context?: Response } | null)?.context?.json?.()) as
      { status?: string } | undefined;
    status = body?.status;
  } catch {
    status = undefined;
  }
  if (status === "trop") return { error: tl.checkTooMany };
  if (status === "non_branchee") return { error: tl.checkNotConnected };
  return { error: tl.checkUnavailable };
}
