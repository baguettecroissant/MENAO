"use server";

import {
  SECRETARY_INSTRUCTIONS_MAX,
  SECRETARY_SPOKEN_NAME_MAX,
  SECRETARY_VOICE_KEYS,
  isForwardMode,
  isSecretaryVoiceKey,
  parseSecretaryLine,
  parseSecretaryVoiceOverride,
  phoneToE164,
  secretaryGreetingToSave,
  secretaryVoice,
  type SecretaryLine,
  type SecretaryVoiceKey,
} from "@menao/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { VoiceSession } from "@/components/assistant/voice-call";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { createClient } from "@/lib/supabase/server";

const t = fr.pro.onboarding.plans.secretary;
// Rubrique Appels (ADR 0244) et Ma formule (minutes).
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
  canBook: z.boolean(),
  visitMinutes: z.union([z.literal(30), z.literal(60), z.literal(90), z.literal(120)]),
  instructions: z.string().max(SECRETARY_INSTRUCTIONS_MAX),
  voice: z.enum(SECRETARY_VOICE_KEYS),
  /** Null : la phrase par défaut, qui suit le nom et la voix. */
  greeting: z.string().max(400).nullable(),
  spokenName: z.string().max(SECRETARY_SPOKEN_NAME_MAX),
  transferUrgent: z.boolean(),
  /** Absent : la base ne connaît pas encore ce réglage (F-423). */
  transferNight: z.boolean().optional(),
  /** Vide : la ligne branchée. */
  urgentPhone: z.string().max(40),
  smsCaller: z.boolean(),
  screenSpam: z.boolean(),
  announceClosed: z.boolean(),
});
export type SecretaryValues = z.infer<typeof settingsSchema>;

/**
 * Réglages de la secrétaire, enregistrés à chaque changement (F-424, ADR 0592) : toutes les
 * valeurs partent ensemble, la dernière envoyée l'emporte.
 */
export async function saveSecretary(
  values: SecretaryValues,
  company: string,
): Promise<{ error?: string }> {
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) return { error: fr.errors.generic };
  const v = parsed.data;
  const urgentPhone = v.urgentPhone.trim() ? phoneToE164(v.urgentPhone) : "";
  if (urgentPhone === null) return { error: t.urgentPhoneInvalid };
  // La phrase par défaut n'est pas gardée : elle suit le nom et la voix (ADR 0473).
  const greeting = secretaryGreetingToSave(
    v.greeting ?? "",
    v.displayName.trim() || company,
    secretaryVoice(v.voice).name,
  );
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_secretary_settings", {
    p_display_name: v.displayName,
    p_can_book: v.canBook,
    p_visit_minutes: v.visitMinutes,
    p_instructions: v.instructions,
    p_voice: v.voice,
    p_greeting: greeting ?? "",
    p_transfer_urgent: v.transferUrgent,
    p_urgent_phone: urgentPhone,
    p_sms_caller: v.smsCaller,
    p_screen_spam: v.screenSpam,
    p_announce_closed: v.announceClosed,
    p_spoken_name: v.spokenName.trim(),
    ...(v.transferNight === undefined ? {} : { p_transfer_night: v.transferNight }),
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  for (const path of PATHS) revalidatePath(path);
  return {};
}

/**
 * L'assistant choisi (F-459, ADR 0623), dans toutes les formules : seul ce choix est enregistré, les
 * réglages du téléphone ne bougent pas.
 */
export async function saveAssistant(voice: SecretaryVoiceKey): Promise<{ error?: string }> {
  if (!isSecretaryVoiceKey(voice)) return { error: fr.errors.generic };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_assistant_voice", { p_voice: voice });
  if (error) return { error: fr.errors.generic };
  for (const path of PATHS) revalidatePath(path);
  return {};
}

/** « En ce moment » (F-424) : une consigne qui s'arrête à sa date ; vide pour l'effacer. */
export async function saveSecretaryNotice(
  notice: string,
  until: string,
): Promise<{ error?: string }> {
  if (notice.length > 300 || (until !== "" && !z.iso.date().safeParse(until).success)) {
    return { error: fr.errors.generic };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("secretary_set_notice", {
    p_notice: notice,
    p_until: until || undefined,
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  for (const path of PATHS) revalidatePath(path);
  return {};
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
