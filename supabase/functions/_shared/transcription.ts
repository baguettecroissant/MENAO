// Transcription vocale (F-05, F-19) derrière une interface commune (ADR 0012) : Voxtral, chez
// Mistral en direct (MISTRAL_API_KEY). Seule exception à « tout par Claude » (ADR 0518) : Anthropic
// ne propose pas de transcription audio. Plus aucun appel via OpenRouter.
import { DICTATION_VOCABULARY, spellMenao } from "../../../packages/core/src/menao-name.ts";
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

const RETRY_MS = 500;
/** Service ou modèle qui ne connaît pas `context_bias` : plus demandé jusqu'au prochain démarrage. */
let vocabularyRefused = false;

class MistralTranscription implements TranscriptionProvider {
  constructor(
    private readonly apiKey: string,
    readonly model: string,
  ) {}

  /** Le nom MENAO et les mots du bâtiment sont soufflés au modèle, puis MENAO est relu (ADR 0620). */
  async transcribe(wav: Uint8Array, _base64: string, language: string | null): Promise<string> {
    let res = await this.send(wav, language, !vocabularyRefused);
    if (!vocabularyRefused && (res.status === 400 || res.status === 422)) {
      await res.body?.cancel();
      res = await this.send(wav, language, false);
      vocabularyRefused = res.ok;
    }
    if (res.status === 429 || res.status >= 500) {
      // Encombrement passager : redemandé une fois.
      await res.body?.cancel();
      await new Promise((done) => setTimeout(done, RETRY_MS));
      res = await this.send(wav, language, !vocabularyRefused);
    }
    if (!res.ok) throw new Error(`Mistral ${res.status}`);
    const body = (await res.json()) as { text?: unknown };
    if (typeof body.text !== "string") throw new Error("Réponse sans texte");
    return spellMenao(body.text);
  }

  private send(wav: Uint8Array, language: string | null, vocabulary: boolean): Promise<Response> {
    const form = new FormData();
    form.append("model", this.model);
    if (language) form.append("language", language);
    if (vocabulary) for (const word of DICTATION_VOCABULARY) form.append("context_bias", word);
    form.append("file", new Blob([wav.slice()], { type: "audio/wav" }), "dictee.wav");
    return fetch(`${mistralBaseUrl()}/v1/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
  }
}

export function transcriptionProvider(): TranscriptionProvider | null {
  const mistralKey = env("MISTRAL_API_KEY");
  if (mistralKey) {
    return new MistralTranscription(
      mistralKey,
      // « voxtral-mini-latest » désigne encore l'ancien modèle : deux fois plus de fautes dans le bruit,
      // et il refusait nos mots du bâtiment (F-497).
      env("AI_TRANSCRIBE_MODEL") || "voxtral-mini-transcribe-3-1",
    );
  }
  return null;
}
