import {
  DICTATION_SAMPLE_RATE,
  MAX_DICTATION_SECONDS,
  SILENCE_RMS,
  SILENCE_WARNING_MS,
  levelFromRms,
  pcm16ToChannels,
  rms,
} from "@menao/core";
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  useAudioStream,
} from "expo-audio";
import { useRef, useState } from "react";
import { transcribeCapture } from "./dictation";

export type DictationState = "idle" | "listening" | "transcribing";
export type DictationError = "denied" | "limit" | "failed" | "silent" | "session" | "rate_limited";

/**
 * Après la fenêtre d'autorisation du micro, l'appli revient au premier plan : la capture lancée
 * tout de suite échoue parfois sans bruit. Elle part après ce délai, et réessaie une fois (F-264).
 */
const AFTER_PERMISSION_MS = 500;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Capture du micro pour la dictée (F-05, F-19), comme sur le site : PCM (expo-audio, iPhone et
 * Android), niveau affiché, silence prolongé signalé, durée limitée (`maxSeconds`, 2 minutes par
 * défaut), puis transcription par l'IA. `onText` reçoit le texte de chaque prise.
 */
export function useDictation({
  onText,
  onError,
  maxSeconds = MAX_DICTATION_SECONDS,
  extra,
}: {
  onText: (text: string) => void;
  onError: (error: DictationError | null) => void;
  maxSeconds?: number;
  /** Champs ajoutés à la transcription (dictée du devis : contexte et langue, F-292). */
  extra?: Record<string, string>;
}) {
  const [state, setState] = useState<DictationState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [quiet, setQuiet] = useState(false);
  const chunks = useRef<Uint8Array[]>([]);
  const format = useRef({ sampleRate: DICTATION_SAMPLE_RATE, channels: 1 });
  // Instants en secondes depuis le début de la capture (horodatage des morceaux reçus).
  const heardAt = useRef(0);
  const shownAt = useRef(-1);
  const stopping = useRef(false);
  // Prise effacée : rien n'est transcrit à l'arrêt.
  const discarding = useRef(false);

  const { stream } = useAudioStream({
    sampleRate: DICTATION_SAMPLE_RATE,
    channels: 1,
    encoding: "int16",
    onBuffer: (buffer) => {
      if (stopping.current) return;
      const bytes = new Uint8Array(buffer.data);
      chunks.current.push(bytes);
      format.current = { sampleRate: buffer.sampleRate, channels: buffer.channels };
      const now = buffer.timestamp;
      const value = rms(pcm16ToChannels(bytes, buffer.channels)[0] ?? new Float32Array(0));
      if (value >= SILENCE_RMS) heardAt.current = now;
      // Affichage rafraîchi dix fois par seconde au plus.
      if (now - shownAt.current >= 0.1) {
        shownAt.current = now;
        setLevel(levelFromRms(value));
        setQuiet((now - heardAt.current) * 1000 >= SILENCE_WARNING_MS);
        setSeconds(Math.floor(now));
      }
      if (buffer.timestamp >= maxSeconds) {
        onError("limit");
        void stop();
      }
    },
  });

  async function start() {
    onError(null);
    if (maxSeconds <= 0) return onError("limit");
    const already = (await getRecordingPermissionsAsync()).granted;
    const permission = already ? { granted: true } : await requestRecordingPermissionsAsync();
    if (!permission.granted) return onError("denied");
    // Autorisation donnée à l'instant : la dictée démarre d'elle-même, sans second appui.
    if (!already) await wait(AFTER_PERMISSION_MS);
    chunks.current = [];
    stopping.current = false;
    discarding.current = false;
    heardAt.current = 0;
    shownAt.current = -1;
    setSeconds(0);
    setLevel(0);
    setQuiet(false);
    try {
      await stream.start();
      setState("listening");
    } catch {
      try {
        await wait(AFTER_PERMISSION_MS);
        await stream.start();
        setState("listening");
      } catch {
        onError("failed");
      }
    }
  }

  async function stop() {
    if (stopping.current) return;
    stopping.current = true;
    try {
      stream.stop();
    } catch {
      // Écran fermé pendant la prise : le micro est déjà rendu, ce qui a été dit se transcrit.
    }
    const captured = chunks.current;
    chunks.current = [];
    if (discarding.current) return setState("idle");
    setState("transcribing");
    const outcome = await transcribeCapture(
      captured,
      format.current.sampleRate,
      format.current.channels,
      extra,
    );
    setState("idle");
    if ("text" in outcome) onText(outcome.text);
    else onError(outcome.error);
  }

  /** Arrête la prise en cours sans la transcrire. */
  function discard() {
    discarding.current = true;
    if (state === "listening") void stop();
    setSeconds(0);
  }

  return { state, seconds, level, quiet, start, stop, discard };
}
