"use client";

import { pickDeviceVoice } from "@menao/core";

/**
 * La voix de l'appareil (F-485, ADR 0646) : gratuite, sans compte ni envoi. Les navigateurs la coupent
 * parfois, ou oublient de dire qu'elle a fini : chaque phrase est dite à part, avec une durée limite.
 */
export const canSpeak = () =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  "SpeechSynthesisUtterance" in window;

/** Dans un toucher : sans cela, l'iPhone refuse de parler plus tard. */
export function wakeVoice(): void {
  if (!canSpeak()) return;
  const silent = new SpeechSynthesisUtterance(" ");
  silent.volume = 0;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(silent);
  // La liste des voix se charge au premier appel.
  window.speechSynthesis.getVoices();
}

const wordsMs = (text: string) => 2500 + text.length * 110;

function say(text: string, genre: "f" | "m", signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const words = new SpeechSynthesisUtterance(text);
    const voice = pickDeviceVoice(
      synth
        .getVoices()
        .map((v) => ({ name: v.name, lang: v.lang, local: v.localService, voice: v })),
      genre,
    );
    words.lang = voice?.lang ?? "fr-FR";
    if (voice) words.voice = voice.voice;
    words.rate = 1.05;
    const done = () => {
      window.clearTimeout(limit);
      signal.removeEventListener("abort", stop);
      resolve();
    };
    const stop = () => {
      synth.cancel();
      done();
    };
    const limit = window.setTimeout(stop, wordsMs(text));
    words.onend = done;
    words.onerror = done;
    signal.addEventListener("abort", stop, { once: true });
    synth.speak(words);
  });
}

/** Dit les phrases l'une après l'autre ; s'arrête dès que `signal` le demande. */
export async function speak(
  sentences: readonly string[],
  genre: "f" | "m",
  signal: AbortSignal,
): Promise<void> {
  if (!canSpeak()) return;
  for (const sentence of sentences) {
    if (signal.aborted) return;
    await say(sentence, genre, signal);
  }
}
