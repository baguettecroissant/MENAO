// Voix de MENAO (F-494, ADR 0655), chez Mistral avec la même clé que la dictée. Le son arrive au fil
// de l'eau : on l'entend pendant que la suite se fabrique. Ni le texte ni le son ne sont conservés.
import {
  floatReader,
  louder,
  pcm16Bytes,
  resampler,
  SPEECH_RATE,
} from "../../../packages/core/src/speech.ts";
import { env } from "./env.ts";

export const speechModel = (): string => env("AI_SPEECH_MODEL") || "voxtral-mini-tts-3-1";

/** Sans premier son d'ici là : une autre voix prend le relais, ou la réponse reste à l'écran. */
const FIRST_SOUND_MS = 3000;

function request(
  input: string,
  voiceId: string,
  format: "pcm" | "mp3",
  signal: AbortSignal,
): Promise<Response> {
  const key = env("MISTRAL_API_KEY");
  if (!key) throw new Error("MISTRAL_API_KEY absente");
  // SPEECH_BASE_URL : faux serveur des essais.
  const base = (env("SPEECH_BASE_URL") || "https://api.mistral.ai").replace(/\/$/, "");
  return fetch(`${base}/v1/audio/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: speechModel(),
      input,
      voice_id: voiceId,
      language: "fr",
      response_format: format,
      stream: format === "pcm",
    }),
    signal,
  });
}

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** Morceaux de son d'une réponse « text/event-stream ». */
async function* sounds(body: ReadableStream<Uint8Array>): AsyncGenerator<Float32Array> {
  const read = floatReader();
  let text = "";
  for await (const part of body.pipeThrough(new TextDecoderStream())) {
    text += part;
    const lines = text.split("\n");
    text = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const { audio_data: audio } = JSON.parse(line.slice(5)) as { audio_data?: unknown };
      if (typeof audio === "string" && audio) yield read(bytesOf(audio));
    }
  }
}

/**
 * Fait dire `text` ; rend le son à 24 000 échantillons par seconde, une fois le premier morceau là.
 * `signal` : la personne a coupé la parole ou raccroché, on arrête de payer la suite.
 */
export async function speakLive(
  text: string,
  voiceId: string,
  signal: AbortSignal,
): Promise<AsyncGenerator<Float32Array>> {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), FIRST_SOUND_MS);
  try {
    const res = await request(text, voiceId, "pcm", AbortSignal.any([signal, late.signal]));
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw new Error(`Mistral ${res.status}`);
    }
    const rest = sounds(res.body);
    const first = await rest.next();
    if (first.done) throw new Error("Réponse sans son");
    return (async function* () {
      yield first.value;
      yield* rest;
    })();
  } finally {
    clearTimeout(timer);
  }
}

/** Fait dire `text` d'un bloc, en MP3 : l'application du téléphone joue des fichiers. */
export async function speakFile(text: string, voiceId: string): Promise<Uint8Array<ArrayBuffer>> {
  const res = await request(text, voiceId, "mp3", AbortSignal.timeout(20_000));
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`Mistral ${res.status}`);
  }
  const { audio_data: audio } = (await res.json()) as { audio_data?: unknown };
  if (typeof audio !== "string" || !audio) throw new Error("Réponse sans son");
  return bytesOf(audio);
}

/** Le son sur 16 bits, envoyé à mesure à la cadence demandée. */
export function soundBody(
  sound: AsyncGenerator<Float32Array>,
  stop: AbortController,
  rate: number,
): ReadableStream<Uint8Array> {
  const change = resampler(SPEECH_RATE, rate);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await sound.next();
        const samples = next.done ? change.end() : change.push(next.value);
        if (samples.length > 0) controller.enqueue(pcm16Bytes(louder(samples)));
        if (next.done) controller.close();
        // Rien à envoyer encore (le filtre retient le début) : on redemande.
        else if (samples.length === 0) await this.pull?.(controller);
      } catch (error) {
        if (!stop.signal.aborted) {
          console.error("Voix coupée en route", error instanceof Error ? error.message : "");
        }
        controller.error(error);
      }
    },
    cancel() {
      stop.abort();
    },
  });
}
