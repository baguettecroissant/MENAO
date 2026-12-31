import {
  DICTATION_SAMPLE_RATE,
  hearTalk,
  levelFromRms,
  NEW_EAR,
  pcm16Seconds,
  pcm16ToChannels,
  rms,
  type TalkDevice,
  type TalkEarHandle,
  type TalkHeard,
  type VisitCut,
  type VisitDevice,
} from "@menao/core";
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioStream,
} from "expo-audio";
import { useRef } from "react";
import { allowAi } from "./ai-consent";
import { speak, voiceIncluded } from "./assistant-voice";
import { transcribeCapture } from "./dictation";
import { supabase } from "./supabase";
import { offerMicrophoneSettings } from "./use-dictation";

/** Son capté par le micro, avant sa mise en forme pour la transcription. */
type Capture = { chunks: readonly Uint8Array[]; sampleRate: number; channels: number };
type OnSound = (bytes: Uint8Array, sampleRate: number, channels: number) => void;

/** Au-delà, on l'écoute sans attendre la réponse : ses premiers mots comptent. */
const RIGHT_MS = 400;

/** L'autorisation vient d'être donnée : lancé aussitôt, le micro échoue parfois sans bruit (F-264). */
const AFTER_PERMISSION_MS = 500;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function understand({
  chunks,
  sampleRate,
  channels,
}: Capture): Promise<Awaited<ReturnType<TalkDevice<Capture>["understand"]>>> {
  const outcome = await transcribeCapture(chunks, sampleRate, channels);
  if ("text" in outcome) return outcome;
  if (outcome.error === "silent") return "rien";
  return outcome.error === "rate_limited" ? "limite" : "echec";
}

/**
 * Micro et transcription du téléphone (F-485, ADR 0646) pour `createTalk` et `createVisit` ; la voix
 * est celle choisie pour les appels (F-494, ADR 0655).
 */
export function useTalkDevices(onLevel: (level: number) => void) {
  const onSound = useRef<OnSound | null>(null);
  const { stream } = useAudioStream({
    sampleRate: DICTATION_SAMPLE_RATE,
    channels: 1,
    encoding: "int16",
    onBuffer: (buffer) =>
      onSound.current?.(new Uint8Array(buffer.data), buffer.sampleRate, buffer.channels),
  });

  async function openMic(): Promise<"micro" | "absent" | null> {
    if (!(await allowAi())) return "absent";
    const known = await getRecordingPermissionsAsync();
    const { granted } = known.granted ? known : await requestRecordingPermissionsAsync();
    if (!granted) {
      if (!known.canAskAgain) offerMicrophoneSettings();
      return "micro";
    }
    if (!known.granted) await wait(AFTER_PERMISSION_MS);
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    try {
      await stream.start();
    } catch {
      await wait(AFTER_PERMISSION_MS);
      await stream.start();
    }
    return null;
  }
  async function closeMic() {
    onSound.current = null;
    onLevel(0);
    try {
      stream.stop();
    } catch {
      // Écran déjà fermé : le micro est rendu.
    }
    // Micro ouvert, l'iPhone parle dans l'écouteur : le haut-parleur revient.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
      () => undefined,
    );
  }

  /** Écoute, et rend un morceau chaque fois que `cut` le demande ; `end` rend le dernier. */
  function capture(cut: (ear: typeof NEW_EAR, heard: TalkHeard) => boolean, onPart: OnPart) {
    let chunks: Uint8Array[] = [];
    let format = { sampleRate: DICTATION_SAMPLE_RATE, channels: 1 };
    let ear = NEW_EAR;
    let heard: TalkHeard = "attend";
    const end = (): boolean => {
      const some = chunks.length > 0;
      if (some) onPart({ chunks, ...format }, heard);
      chunks = [];
      ear = NEW_EAR;
      heard = "attend";
      return some;
    };
    onSound.current = (bytes, sampleRate, channels) => {
      chunks.push(bytes);
      format = { sampleRate, channels };
      const level = rms(pcm16ToChannels(bytes, channels)[0] ?? new Float32Array(0));
      onLevel(levelFromRms(level));
      const ms = pcm16Seconds(bytes.byteLength, sampleRate, channels) * 1000;
      ({ ear, heard } = hearTalk(ear, level, ms));
      if (cut(ear, heard)) end();
    };
    return end;
  }

  const talk: TalkDevice<Capture> = {
    async listen() {
      // La fonction se réveille pendant qu'il parle.
      for (const name of ["transcribe", "artisan-agent", "assistant-speech"]) {
        void supabase.functions.invoke(name, { method: "GET" });
      }
      if ((await Promise.race([voiceIncluded(), wait(RIGHT_MS)])) === false) return "formule";
      const refused = await openMic();
      if (refused) return refused;
      type Got = Awaited<TalkEarHandle<Capture>["recording"]>;
      let close: (got: Got) => void = () => undefined;
      const recording = new Promise<Got>((resolve) => {
        close = resolve;
      });
      const finish = capture(
        (_, heard) => heard === "fini" || heard === "personne",
        (audio, heard) => void closeMic().then(() => close({ audio, heard })),
      );
      const drop = () => void closeMic().then(() => close(null));
      void voiceIncluded().then((included) => {
        if (!included) void closeMic().then(() => close("formule"));
      });
      return {
        recording,
        // Rien de capté : comme si personne n'avait parlé.
        finish: () => {
          if (!finish()) drop();
        },
        drop,
      };
    },
    understand,
    speak,
  };
  const visit: VisitDevice<Capture> = {
    async record(cut: VisitCut, onPart) {
      const refused = await openMic();
      if (refused) return refused;
      const end = capture((ear) => cut(ear), onPart);
      return {
        async stop() {
          end();
          await closeMic();
        },
      };
    },
    understand,
  };
  return { talk, visit };
}
type OnPart = (audio: Capture, heard: TalkHeard) => void;
