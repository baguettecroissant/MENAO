// Écoute en direct (F-495, ADR 0656), chez Mistral avec la même clé que la dictée. L'écran parle
// directement au service, avec un jeton qui ne sert qu'une fois et expire en quinze minutes : la clé
// ne quitte pas le serveur, le son n'y passe pas et n'est pas conservé.
import { DICTATION_VOCABULARY } from "../../../packages/core/src/menao-name.ts";
import { env } from "./env.ts";

export type ListenPass = { adresse: string; jeton: string; mots: readonly string[] };

export async function listenPass(): Promise<ListenPass | null> {
  const key = env("MISTRAL_API_KEY");
  if (!key || env("AI_LISTEN_LIVE") === "non") return null;
  const model = env("AI_LISTEN_MODEL") || "voxtral-mini-transcribe-realtime-3";
  // LISTEN_BASE_URL : faux serveur des essais.
  const base = (env("LISTEN_BASE_URL") || "https://api.mistral.ai").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/v1/client/sessions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ purpose: "realtime", model }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(`Mistral ${res.status}`);
    }
    const { client_secret: secret } = (await res.json()) as { client_secret?: { value?: unknown } };
    if (typeof secret?.value !== "string") throw new Error("Réponse sans jeton");
    return {
      adresse: `${base.replace(/^http/, "ws")}/v1/audio/transcriptions/realtime?model=${encodeURIComponent(model)}`,
      jeton: secret.value,
      mots: DICTATION_VOCABULARY,
    };
  } catch (error) {
    // Sans écoute en direct, la phrase est enregistrée puis transcrite, comme avant.
    console.error("Écoute en direct refusée", error instanceof Error ? error.message : "");
    return null;
  }
}
