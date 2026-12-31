import {
  createLiveEar,
  DICTATION_SAMPLE_RATE,
  hearLive,
  hearTalk,
  levelFromRms,
  LIVE_RATE,
  type LiveEar,
  type LiveSocket,
  nearBase,
  NEW_EAR,
  pcm16Bytes,
  pcm16Seconds,
  pcm16ToChannels,
  resampler,
  rms,
  type SecretaryVoiceKey,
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
import { useEffect, useRef } from "react";
import { allowAi } from "./ai-consent";
import { livePass, speak, voiceIncluded } from "./assistant-voice";
import { transcribeCapture } from "./dictation";
import { supabase } from "./supabase";
import { offerMicrophoneSettings } from "./use-dictation";

/** Son capté par le micro, avant sa mise en forme pour la transcription. */
type Capture = { chunks: readonly Uint8Array[]; sampleRate: number; channels: number };
/** Une phrase : déjà écrite par l'écoute en direct (F-495), ou un son à transcrire. */
type Phrase = Capture | { text: string };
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
}: Capture): Promise<Awaited<ReturnType<VisitDevice<Capture>["understand"]>>> {
  const outcome = await transcribeCapture(chunks, sampleRate, channels);
  if ("text" in outcome) return outcome;
  if (outcome.error === "silent") return "rien";
  return outcome.error === "rate_limited" ? "limite" : "echec";
}

const socketOf = (address: string, protocols: string[]): LiveSocket =>
  new WebSocket(address, protocols) as unknown as LiveSocket;

/** Son du micro au format de l'écoute en direct ; le téléphone choisit parfois sa propre cadence. */
function liveSound() {
  let rate = LIVE_RATE;
  let change = resampler(rate, LIVE_RATE);
  return (bytes: Uint8Array, sampleRate: number, channels: number): Uint8Array => {
    if (sampleRate === LIVE_RATE && channels === 1) return bytes;
    if (sampleRate !== rate) {
      rate = sampleRate;
      change = resampler(rate, LIVE_RATE);
    }
    return pcm16Bytes(change.push(pcm16ToChannels(bytes, channels)[0] ?? new Float32Array(0)));
  };
}

/**
 * Micro et transcription du téléphone (F-485, ADR 0646) pour `createTalk` et `createVisit` ; la voix
 * est celle choisie pour les appels (F-494, ADR 0655).
 */
export function useTalkDevices(onLevel: (level: number) => void, voice: SecretaryVoiceKey) {
  const live = useRef<LiveEar | null>(null);
  useEffect(
    () => () => {
      live.current?.close();
      live.current = null;
    },
    [],
  );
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
  function capture(
    cut: (ear: typeof NEW_EAR, heard: TalkHeard) => TalkHeard | boolean,
    onPart: OnPart,
    onPcm?: (...sound: Parameters<OnSound>) => void,
  ) {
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
      onPcm?.(bytes, sampleRate, channels);
      const over = cut(ear, heard);
      if (typeof over === "string") heard = over;
      if (over) end();
    };
    return end;
  }

  const talk: TalkDevice<Phrase> = {
    async listen() {
      // La fonction se réveille pendant qu'il parle.
      if (!live.current) {
        for (const name of ["transcribe", "artisan-agent", "assistant-speech"]) {
          void supabase.functions.invoke(nearBase(name), { method: "GET" });
        }
        // La consigne se met en mémoire pendant qu'il parle : la première réponse vient plus vite.
        void supabase.functions.invoke(nearBase("artisan-agent"), {
          body: { reveil: true, joins: true },
        });
      }
      if ((await Promise.race([voiceIncluded(), wait(RIGHT_MS)])) === false) return "formule";
      const ears = (live.current ??= createLiveEar({ pass: livePass, connect: socketOf }));
      const refused = await openMic();
      if (refused) return refused;
      const turn = ears.turn();
      const format = liveSound();
      let quietMs = 0;
      type Got = Awaited<TalkEarHandle<Phrase>["recording"]>;
      let close: (got: Got) => void = () => undefined;
      const recording = new Promise<Got>((resolve) => {
        close = resolve;
      });
      const finish = capture(
        (ear, heard) => {
          quietMs = ear.quietMs;
          const now = hearLive(turn, ear, heard);
          return (now === "fini" || now === "personne") && now;
        },
        (audio, heard) => {
          const direct = turn.alive();
          // Le micro se rend pendant que les derniers mots arrivent.
          void Promise.all([turn.end(), closeMic()]).then(([text]) =>
            close({ audio: direct && text ? { text } : audio, heard }),
          );
        },
        (...sound) => turn.push(format(...sound), quietMs),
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
    understand: async (phrase) => {
      if (!("text" in phrase)) return understand(phrase);
      return phrase.text ? phrase : "rien";
    },
    speak: (lines, signal) => speak(lines, signal, voice),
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
