// Edge Function voice-speech (F-494, ADR 0655) : la voix de l'assistant au téléphone. Pendant un appel,
// Vapi envoie chaque bout de phrase et attend le son brut (16 bits, un canal, à la cadence demandée).
// Accès : l'adresse signée de l'appel (préparée par voice-session ou voice-assistant), ou le secret
// partagé de Vapi pour les assistantes de MENAO, dont la voix est fixée dans leur modèle.
// Toute erreur est rendue telle quelle : Vapi continue avec la voix de secours.
// Aucun texte dans les journaux.
import { isSecretaryVoiceKey, secretaryVoice } from "../../../packages/core/src/secretary-voice.ts";
import { phoneSpeech, SPEECH_MAX_LENGTH, SPEECH_RATES } from "../../../packages/core/src/speech.ts";
import { sameSecret, verifySpeechUrl } from "../../../packages/core/src/voice-assistant.ts";
import { json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { soundBody, speakLive } from "../_shared/speech.ts";

async function voiceOf(req: Request): Promise<string | null> {
  const secret = env("VAPI_SERVER_SECRET");
  if (!secret) return null;
  // La signature d'abord : en cours d'appel, Vapi ajoute parfois son en-tête à une adresse signée.
  const signed = await verifySpeechUrl(secret, req.url, new Date());
  if (signed) return signed;
  return sameSecret(req.headers.get("x-vapi-secret") ?? "", secret)
    ? new URL(req.url).searchParams.get("voix")
    : null;
}

Deno.serve(async (req) => {
  // Réveil : rien n'est lu.
  if (req.method === "GET") return new Response(null, { status: 204 });
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const key = await voiceOf(req);
  if (!isSecretaryVoiceKey(key)) return json({ status: "forbidden" }, 401);

  const body = (await req.json().catch(() => null)) as {
    message?: { type?: unknown; text?: unknown; sampleRate?: unknown };
  } | null;
  const text = typeof body?.message?.text === "string" ? body.message.text.trim() : "";
  const rate = SPEECH_RATES.find((r) => r === body?.message?.sampleRate);
  if (!text || text.length > SPEECH_MAX_LENGTH || !rate) return json({ status: "invalid" }, 400);

  const stop = new AbortController();
  try {
    const sound = await speakLive(phoneSpeech(text), secretaryVoice(key).voiceId, stop.signal);
    return new Response(soundBody(sound, stop, rate), {
      headers: { "Content-Type": "application/octet-stream" },
    });
  } catch (error) {
    stop.abort();
    console.error("voice-speech : pas de son", error instanceof Error ? error.message : "");
    return json({ status: "unavailable" }, 503);
  }
});
