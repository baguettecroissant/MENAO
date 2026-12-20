// Transcription vocale (F-05, F-19) derrière une interface commune (ADR 0012) : Voxtral, chez
// Mistral en direct (MISTRAL_API_KEY). Seule exception à « tout par Claude » (ADR 0518) : Anthropic
// ne propose pas de transcription audio. Plus aucun appel via OpenRouter.
import { env } from "./env.ts";

/** Adresse de l'API Mistral ; TRANSCRIBE_BASE_URL la remplace en CI (faux serveur). */
function mistralBaseUrl(): string {
  return (env("TRANSCRIBE_BASE_URL") || "https://api.mistral.ai").replace(/\/$/, "");
}

export interface TranscriptionProvider {
  readonly model: string;
  /**
   * wav : WAV PCM 16 bits mono ; base64 : le même contenu encodé. language : code de la langue
   * parlée (« fr »), ou null pour la reconnaissance automatique (dictée multilingue, F-292).
   */
  transcribe(wav: Uint8Array, base64: string, language: string | null): Promise<string>;
}

class MistralTranscription implements TranscriptionProvider {
  constructor(
    private readonly apiKey: string,
    readonly model: string,
  ) {}

  async transcribe(wav: Uint8Array, _base64: string, language: string | null): Promise<string> {
    const form = new FormData();
    form.append("model", this.model);
    if (language) form.append("language", language);
    form.append("file", new Blob([wav.slice()], { type: "audio/wav" }), "dictee.wav");
    const res = await fetch(`${mistralBaseUrl()}/v1/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`Mistral ${res.status}`);
    const body = (await res.json()) as { text?: unknown };
    if (typeof body.text !== "string") throw new Error("Réponse sans texte");
    return body.text;
  }
}

export function transcriptionProvider(): TranscriptionProvider | null {
  const mistralKey = env("MISTRAL_API_KEY");
  if (mistralKey) {
    return new MistralTranscription(
      mistralKey,
      env("AI_TRANSCRIBE_MODEL") || "voxtral-mini-latest",
    );
  }
  return null;
}
