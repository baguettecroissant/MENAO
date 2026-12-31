"use client";

import {
  createLiveEar,
  hearLive,
  hearTalk,
  levelFromRms,
  LIVE_RATE,
  type LiveEar,
  type LiveSocket,
  type LiveTurn,
  MAX_DICTATION_SECONDS,
  nearBase,
  NEW_EAR,
  pcm16Bytes,
  resampler,
  rms,
  type SecretaryVoiceKey,
  type TalkDevice,
  type TalkHeard,
  type VisitDevice,
} from "@menao/core";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { createClient } from "@/lib/supabase/client";
import { dictationSupported, recordingToWav } from "@/lib/project/dictation";
import { wakeAgent } from "./agent-client";
import { livePass, readyHums, speak, voiceIncluded } from "./assistant-voice";

/** Micro refusé. */
class MicError extends Error {}

const TICK_MS = 50;

/** Une phrase : déjà écrite par l'écoute en direct, ou un enregistrement à transcrire. */
type Phrase = Blob | { text: string };
type Ear = {
  /** Fin de l'enregistrement ; `null` s'il a été abandonné. */
  recording: Promise<{ audio: Blob; heard: TalkHeard } | null>;
  /** Fini : garde ce qui est dit. */
  finish(): void;
  /** Abandonne tout. */
  drop(): void;
};

/**
 * Rend le son du micro à mesure, au format de l'écoute en direct (16 bits, `LIVE_RATE`). `false` :
 * navigateur trop ancien.
 */
async function tapSound(
  context: AudioContext,
  source: MediaStreamAudioSourceNode,
  onSound: (pcm: Uint8Array) => void,
): Promise<boolean> {
  try {
    await context.audioWorklet.addModule("/audio/micro.js");
    const tap = new AudioWorkletNode(context, "micro", { numberOfOutputs: 0 });
    const change = resampler(context.sampleRate, LIVE_RATE);
    tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      const samples = change.push(data);
      if (samples.length > 0) onSound(pcm16Bytes(samples));
    };
    source.connect(tap);
    return true;
  } catch {
    return false;
  }
}

/**
 * Écoute une phrase : s'arrête toute seule quand il a fini, d'après l'écoute en direct (`live`), sinon
 * au silence (`hearTalk`). `onLevel` : force de la voix, de 0 à 1. `until` remplace la fin de phrase
 * (récit d'une visite, coupé en morceaux).
 */
async function openEar({
  stream,
  onLevel,
  live,
  until,
}: {
  stream: MediaStream;
  onLevel: (level: number) => void;
  live?: LiveTurn;
  until?: (state: { quietMs: number; spokenMs: number; waitedMs: number }) => boolean;
}): Promise<Ear> {
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  const context = new AudioContext();
  void context.resume();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  let ear = NEW_EAR;
  let heard: TalkHeard = "attend";
  let kept = true;
  if (live) void tapSound(context, source, (pcm) => live.push(pcm, ear.quietMs));
  let last = performance.now();
  // Minuterie plutôt qu'image par image : l'écoute continue écran en veille.
  const timer = window.setInterval(() => {
    const now = performance.now();
    const ms = Math.min(now - last, 500);
    last = now;
    if (context.state !== "running") return;
    analyser.getFloatTimeDomainData(data);
    const level = rms(data);
    onLevel(levelFromRms(level));
    ({ ear, heard } = hearTalk(ear, level, ms));
    if (live) heard = hearLive(live, ear, heard);
    const over = until ? until(ear) : heard === "fini" || heard === "personne";
    if (over || ear.waitedMs >= MAX_DICTATION_SECONDS * 1000) stop();
  }, TICK_MS);
  const stop = () => {
    if (recorder.state !== "inactive") recorder.stop();
  };
  const recording = new Promise<{ audio: Blob; heard: TalkHeard } | null>((resolve) => {
    recorder.onstop = () => {
      window.clearInterval(timer);
      source.disconnect();
      void context.close();
      onLevel(0);
      resolve(kept ? { audio: new Blob(chunks, { type: recorder.mimeType }), heard } : null);
    };
  });
  recorder.start();
  return {
    recording,
    finish: stop,
    drop() {
      kept = false;
      stop();
    },
  };
}

async function openMic(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    throw new MicError();
  }
}

const closeMic = (stream: MediaStream | null) =>
  stream?.getTracks().forEach((track) => track.stop());

/** Ce qui a été dit, en texte. Un enregistrement vide ne part pas. */
async function understand(
  recording: Blob,
): Promise<Awaited<ReturnType<TalkDevice<Blob>["understand"]>>> {
  try {
    const audio = await recordingToWav(recording);
    if (audio.silent) return "rien";
    const session = await ensureSession();
    if (!session) return "echec";
    const result = await invokeFunction<{ status: string; text?: string }>(
      session.supabase,
      nearBase("transcribe"),
      { audio: audio.base64 },
    );
    if (result.status === "ok") {
      const text = ("text" in result && result.text?.trim()) || "";
      return text ? { text } : "rien";
    }
    return result.status === "rate_limited" ? "limite" : "echec";
  } catch {
    return "echec";
  }
}

/** Au-delà, on l'écoute sans attendre la réponse : ses premiers mots comptent. */
const RIGHT_MS = 400;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const refused = (error: unknown): "micro" => {
  if (error instanceof MicError) return "micro";
  throw error;
};

const socketOf = (address: string, protocols: string[]): LiveSocket =>
  new WebSocket(address, protocols) as unknown as LiveSocket;

/** Ordinateur : le micro reste ouvert d'une phrase à l'autre, sans rien écouter entre deux. */
const keepsMic = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/**
 * Se parler (`createTalk`) : le micro du navigateur, l'écoute en direct (F-495), la transcription en
 * secours, et la voix choisie. `close` rend tout.
 */
export function talkDevice(
  onLevel: (level: number) => void,
  voice: SecretaryVoiceKey,
): TalkDevice<Phrase> & { close(): void } {
  let live: LiveEar | null = null;
  let mic: MediaStream | null = null;
  let closed = false;
  let awake = false;
  const release = () => {
    closeMic(mic);
    mic = null;
  };
  return {
    async listen() {
      if (!dictationSupported()) return "absent";
      if (!awake) wakeAgent(createClient());
      awake = true;
      // Avant le micro : inutile de le demander pour une conversation que la formule ne comprend pas.
      if ((await Promise.race([voiceIncluded(), wait(RIGHT_MS)])) === false) return "formule";
      try {
        void readyHums(voice);
        live ??= createLiveEar({ pass: livePass, connect: socketOf });
        const stream = mic?.active ? mic : await openMic();
        if (closed) {
          closeMic(stream);
          return "absent";
        }
        mic = stream;
        const turn = live.turn();
        const ear = await openEar({ stream, onLevel, live: turn });
        const recording = ear.recording.then(async (got) => {
          // Micro rendu à chaque phrase sur un téléphone : l'iPhone baisse la voix tant qu'il est ouvert.
          if (!keepsMic() || !got) release();
          const direct = turn.alive();
          const text = await turn.end();
          return got && direct && text ? { ...got, audio: { text } } : got;
        });
        const refusal = new Promise<"formule">((resolve) => {
          void voiceIncluded().then((included) => {
            if (included) return;
            resolve("formule");
            ear.drop();
          });
        });
        return { ...ear, recording: Promise.race([refusal, recording]) };
      } catch (error) {
        return refused(error);
      }
    },
    async understand(phrase) {
      if (phrase instanceof Blob) return understand(phrase);
      return phrase.text ? phrase : "rien";
    },
    speak: (lines, signal) => speak(lines, signal, voice),
    close() {
      closed = true;
      release();
      live?.close();
    },
  };
}

/** Raconter une visite (`createVisit`) : un seul micro, un enregistrement par morceau. */
export const visitDevice = (onLevel: (level: number) => void): VisitDevice<Blob> => ({
  async record(cut, onPart) {
    if (!dictationSupported()) return "absent";
    try {
      const stream = await openMic();
      let going = true;
      let ear = await openEar({ stream, onLevel, until: cut });
      const over = (async () => {
        for (;;) {
          const got = await ear.recording;
          // Le morceau suivant s'ouvre avant d'écrire celui-ci : rien n'est perdu entre les deux.
          if (going) ear = await openEar({ stream, onLevel, until: cut });
          if (got) onPart(got.audio);
          if (!going) {
            ear.drop();
            return;
          }
        }
      })().finally(() => closeMic(stream));
      return {
        async stop() {
          going = false;
          ear.finish();
          await over;
        },
      };
    } catch (error) {
      return refused(error);
    }
  },
  understand,
});
