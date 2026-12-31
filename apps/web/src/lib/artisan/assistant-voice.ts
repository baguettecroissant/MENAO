"use client";

import type { TalkMute } from "@menao/core";
import { env } from "@/env";
import { ensureSession } from "@/lib/project/client";

/**
 * La voix de l'assistante (F-494, ADR 0655) : celle choisie pour les appels, jouée à mesure qu'elle
 * arrive. Rien n'est gardé.
 */
const RATE = 24_000;
/** Avance prise sur le réseau avant le premier mot. */
const LEAD_S = 0.12;

let context: AudioContext | null = null;

/** Safari mêle micro et haut-parleur : sans cela, la voix sort trop bas, ou pas du tout en silencieux. */
function loudspeaker(on: boolean): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = on ? "playback" : "auto";
}

/** Dans un toucher : sans cela, l'iPhone refuse de parler plus tard. */
export function wakeVoice(): void {
  if (typeof AudioContext === "undefined") return;
  context ??= new AudioContext({ sampleRate: RATE });
  void context.resume();
  const silent = context.createBufferSource();
  silent.buffer = context.createBuffer(1, 1, RATE);
  silent.connect(context.destination);
  silent.start();
}

const REFUSED: Record<string, TalkMute> = { non_inclus: "formule", minutes_epuisees: "minutes" };

async function request(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  const session = await ensureSession();
  const token = (await session?.supabase.auth.getSession())?.data.session?.access_token;
  return fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/assistant-speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });
}

async function muteOf(response: Response): Promise<TalkMute> {
  const answer = (await response.json().catch(() => null)) as { status?: string } | null;
  return REFUSED[answer?.status ?? ""] ?? "muette";
}

let right: Promise<boolean> | null = null;

/**
 * La formule comprend-elle la voix ? Demandé dès l'ouverture de la discussion, puis retenu (un refus,
 * une minute : il vient peut-être de changer de formule). Un doute (réseau) laisse la voix s'ouvrir.
 */
export function voiceIncluded(): Promise<boolean> {
  right ??= (async () => {
    try {
      const response = await request({ etat: true });
      const included = response.ok || (await muteOf(response)) !== "formule";
      if (!included) setTimeout(() => (right = null), 60_000);
      return included;
    } catch {
      right = null;
      return true;
    }
  })();
  return right;
}

/** Joue les morceaux bout à bout ; rend la main quand le dernier est fini. */
async function play(
  body: ReadableStream<Uint8Array>,
  out: AudioContext,
  signal: AbortSignal,
): Promise<void> {
  const playing = new Set<AudioBufferSourceNode>();
  let at = 0;
  let rest = new Uint8Array(0);
  const quiet = () => {
    for (const source of playing) source.stop();
  };
  signal.addEventListener("abort", quiet, { once: true });
  try {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done || signal.aborted) break;
      // Un échantillon tient sur deux octets, que le réseau peut séparer.
      const bytes = new Uint8Array(rest.length + value.length);
      bytes.set(rest);
      bytes.set(value, rest.length);
      const count = bytes.length >> 1;
      rest = bytes.slice(count * 2);
      if (count === 0) continue;
      const view = new DataView(bytes.buffer);
      const buffer = out.createBuffer(1, count, RATE);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < count; i++) samples[i] = view.getInt16(i * 2, true) / 0x8000;
      const source = out.createBufferSource();
      source.buffer = buffer;
      source.connect(out.destination);
      // En retard : on reprend de l'avance ; sinon les morceaux se touchent.
      if (at < out.currentTime) at = out.currentTime + LEAD_S;
      source.start(at);
      at += buffer.duration;
      playing.add(source);
      source.onended = () => playing.delete(source);
    }
    // L'horloge du son, pas une minuterie : elle s'arrête si le téléphone coupe la parole.
    while (!signal.aborted && playing.size > 0 && out.currentTime < at) {
      const before = out.currentTime;
      await new Promise((resolve) => setTimeout(resolve, 80));
      if (out.currentTime === before && out.state !== "running") break;
    }
  } finally {
    signal.removeEventListener("abort", quiet);
    quiet();
  }
}

/** Dit les phrases ; s'arrête dès que `signal` le demande. Rend pourquoi elle n'a pas pu. */
export async function speak(
  sentences: readonly string[],
  signal: AbortSignal,
): Promise<TalkMute | null> {
  if (!context) return "muette";
  if (sentences.length === 0) return null;
  try {
    const response = await request({ texte: sentences.join(" "), format: "pcm" }, signal);
    if (!response.ok || !response.body) return await muteOf(response);
    loudspeaker(true);
    await context.resume();
    await play(response.body, context, signal);
    return null;
  } catch {
    return signal.aborted ? null : "muette";
  } finally {
    loudspeaker(false);
  }
}
