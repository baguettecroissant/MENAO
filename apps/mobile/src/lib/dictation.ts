import { captureToWav, nearBase, toBase64 } from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { ensureSession } from "./project";
import { supabase } from "./supabase";

export type DictationOutcome =
  { text: string } | { error: "silent" | "session" | "rate_limited" | "failed" };

/**
 * Dictée (F-05), comme sur le site : morceaux PCM 16 bits capturés par le micro, convertis en WAV
 * PCM 16 bits mono 16 kHz (`@menao/core`), puis transcrits par la fonction transcribe (session
 * anonyme de recherche au besoin, ADR 0012). Rien n'est envoyé si aucun son n'a été capté.
 */
export async function transcribeCapture(
  chunks: readonly Uint8Array[],
  sampleRate: number,
  channels: number,
  /** Dictée du devis (F-292) : { context: "devis", language: "pt" | "auto" }. */
  extra: Record<string, string> = {},
): Promise<DictationOutcome> {
  const { wav, silent } = captureToWav(chunks, sampleRate, channels);
  if (silent) return { error: "silent" };
  if (!(await ensureSession())) return { error: "session" };
  const body = { audio: toBase64(wav), ...extra };
  let payload = await transcribe(body);
  // Session périmée ou fermée depuis un autre appareil (F-448) : renouvelée, puis redemandée une
  // fois ; sinon la personne doit se reconnecter.
  if (payload?.status === "forbidden") {
    const { error } = await supabase.auth.refreshSession();
    if (error) return { error: "session" };
    payload = await transcribe(body);
  }
  // Du bruit, sans un mot : rien n'a été dit.
  if (payload?.status === "ok") return payload.text ? { text: payload.text } : { error: "silent" };
  if (payload?.status === "forbidden") return { error: "session" };
  return { error: payload?.status === "rate_limited" ? "rate_limited" : "failed" };
}

type Transcribed = { status: string; text?: string } | null;

async function transcribe(body: Record<string, string>): Promise<Transcribed> {
  const { data, error } = await supabase.functions.invoke<Transcribed>(nearBase("transcribe"), {
    body,
  });
  if (error instanceof FunctionsHttpError) {
    return (await error.context.json().catch(() => null)) as Transcribed;
  }
  return error ? null : data;
}
