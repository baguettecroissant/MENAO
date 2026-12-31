import {
  DICTATION_SAMPLE_RATE,
  hearTalk,
  levelFromRms,
  nearBase,
  NEW_EAR,
  openPhrase,
  pcm16Bytes,
  pcm16Seconds,
  pcm16ToChannels,
  resampler,
  rms,
  type SecretaryVoiceKey,
  type TalkDevice,
  type VisitCut,
  type VisitDevice,
  type Written,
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
/** Le premier son se fait attendre : on dit tout de même qu'on écoute. */
const FIRST_SOUND_MS = 1500;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function understand({ chunks, sampleRate, channels }: Capture): Promise<Written> {
  const outcome = await transcribeCapture(chunks, sampleRate, channels);
  if ("text" in outcome) return outcome;
  if (outcome.error === "silent") return "rien";
  return outcome.error === "rate_limited" ? "limite" : "echec";
}

/** Son du micro au format de la transcription ; le téléphone choisit parfois sa propre cadence. */
function talkSound() {
  let rate = DICTATION_SAMPLE_RATE;
  let change = resampler(rate, DICTATION_SAMPLE_RATE);
  return (bytes: Uint8Array, sampleRate: number, channels: number): Uint8Array => {
    if (sampleRate === DICTATION_SAMPLE_RATE && channels === 1) return bytes;
    if (sampleRate !== rate) {
      rate = sampleRate;
      change = resampler(rate, DICTATION_SAMPLE_RATE);
    }
    return pcm16Bytes(change.push(pcm16ToChannels(bytes, channels)[0] ?? new Float32Array(0)));
  };
}

/**
 * Micro et transcription du téléphone (F-485, ADR 0646) pour `createTalk` et `createVisit` ; la voix
 * est celle choisie pour les appels (F-494, ADR 0655).
 */
export function useTalkDevices(onLevel: (level: number) => void, voice: SecretaryVoiceKey) {
  const awake = useRef(false);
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
  function capture(cut: VisitCut, onPart: (audio: Capture) => void) {
    let chunks: Uint8Array[] = [];
    let format = { sampleRate: DICTATION_SAMPLE_RATE, channels: 1 };
    let ear = NEW_EAR;
    const end = (): boolean => {
      const some = chunks.length > 0;
      if (some) onPart({ chunks, ...format });
      chunks = [];
      ear = NEW_EAR;
      return some;
    };
    onSound.current = (bytes, sampleRate, channels) => {
      chunks.push(bytes);
      format = { sampleRate, channels };
      const level = rms(pcm16ToChannels(bytes, channels)[0] ?? new Float32Array(0));
      onLevel(levelFromRms(level));
      const ms = pcm16Seconds(bytes.byteLength, sampleRate, channels) * 1000;
      ({ ear } = hearTalk(ear, level, ms));
      if (cut(ear)) end();
    };
    return end;
  }

  const talk: TalkDevice<Promise<Written>> = {
    async listen() {
      // Les fonctions se réveillent pendant qu'il parle.
      if (!awake.current) {
        awake.current = true;
        for (const name of ["transcribe", "artisan-agent", "assistant-speech"]) {
          void supabase.functions.invoke(nearBase(name), { method: "GET" });
        }
        // La consigne se met en mémoire pendant qu'il parle : la première réponse vient plus vite.
        void supabase.functions.invoke(nearBase("artisan-agent"), {
          body: { reveil: true, joins: true },
        });
      }
      if ((await Promise.race([voiceIncluded(), wait(RIGHT_MS)])) === false) return "formule";
      const format = talkSound();
      const phrase = openPhrase({
        write: (pcm) =>
          understand({ chunks: [pcm], sampleRate: DICTATION_SAMPLE_RATE, channels: 1 }),
        onLevel,
        // Remplacée par une autre phrase : le micro n'est plus à elle.
        release: () => (onSound.current === mine ? closeMic() : undefined),
      });
      // Prêt avant l'ouverture : le premier son compte, et dit que le micro capte vraiment.
      let heard = () => {};
      const first = new Promise<void>((resolve) => (heard = resolve));
      const mine: OnSound = (...sound) => {
        heard();
        phrase.push(format(...sound));
      };
      onSound.current = mine;
      const refused = await openMic();
      if (refused) return refused;
      await Promise.race([first, wait(FIRST_SOUND_MS)]);
      void voiceIncluded().then((included) => {
        if (!included) phrase.refuse();
      });
      return phrase.handle;
    },
    understand: (phrase) => phrase,
    speak: (lines, signal) => speak(lines, signal, voice),
  };
  const visit: VisitDevice<Capture> = {
    async record(cut: VisitCut, onPart) {
      const refused = await openMic();
      if (refused) return refused;
      const end = capture(cut, onPart);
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
