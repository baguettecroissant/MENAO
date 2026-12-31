"use client";

import {
  captureToWav,
  DICTATION_SAMPLE_RATE,
  hearTalk,
  levelFromRms,
  MAX_DICTATION_SECONDS,
  nearBase,
  NEW_EAR,
  openPhrase,
  pcm16Bytes,
  resampler,
  rms,
  type SecretaryVoiceKey,
  type TalkDevice,
  type TalkHeard,
  toBase64,
  type VisitDevice,
  type Written,
} from "@menao/core";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { createClient } from "@/lib/supabase/client";
import { dictationSupported, recordingToWav } from "@/lib/project/dictation";
import { wakeAgent } from "./agent-client";
import { readyHums, speak, voiceIncluded } from "./assistant-voice";

/** Micro refusé. */
class MicError extends Error {}

const TICK_MS = 50;

type Ear = {
  /** Fin de l'enregistrement ; `null` s'il a été abandonné. */
  recording: Promise<{ audio: Blob; heard: TalkHeard } | null>;
  /** Fini : garde ce qui est dit. */
  finish(): void;
  /** Abandonne tout. */
  drop(): void;
};

/**
 * Enregistre un morceau du récit d'une visite, jusqu'à ce que `until` le demande. `onLevel` : force de
 * la voix, de 0 à 1.
 */
async function openEar({
  stream,
  onLevel,
  until,
}: {
  stream: MediaStream;
  onLevel: (level: number) => void;
  until: (state: { quietMs: number; spokenMs: number; waitedMs: number }) => boolean;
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
    if (until(ear) || ear.waitedMs >= MAX_DICTATION_SECONDS * 1000) stop();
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

/**
 * Sans volume automatique : il monte le bruit pendant les silences et écrase les mots dits plus bas.
 * Mesuré, des morceaux de phrase disparaissaient (F-497). La voix est amplifiée avant d'être transcrite.
 */
async function openMic(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
    });
  } catch {
    throw new MicError();
  }
}

const closeMic = (stream: MediaStream | null) =>
  stream?.getTracks().forEach((track) => track.stop());

/** Ce qui a été dit, en texte. Un son vide ne part pas. */
async function transcribe({
  base64,
  silent,
}: {
  base64: string;
  silent: boolean;
}): Promise<Written> {
  if (silent) return "rien";
  const session = await ensureSession();
  if (!session) return "echec";
  const result = await invokeFunction<{ status: string; text?: string }>(
    session.supabase,
    nearBase("transcribe"),
    { audio: base64 },
  );
  if (result.status === "ok") {
    const text = ("text" in result && result.text?.trim()) || "";
    return text ? { text } : "rien";
  }
  return result.status === "rate_limited" ? "limite" : "echec";
}
const understand = (recording: Blob): Promise<Written> =>
  recordingToWav(recording)
    .then(transcribe)
    .catch(() => "echec");
const write = (pcm: Uint8Array): Promise<Written> => {
  const { wav, silent } = captureToWav([pcm], DICTATION_SAMPLE_RATE, 1);
  return transcribe({ base64: silent ? "" : toBase64(wav), silent });
};

/** Son gardé entre deux phrases : il reprend souvent la parole avant qu'on l'écoute. */
const BETWEEN = DICTATION_SAMPLE_RATE * 2 * 1.5;
/** Le micro est ouvert, mais rien n'en sort : il est pris ailleurs. */
const MUTE_MS = 4000;

/**
 * Micro d'une conversation : une fois ouvert, il capte sans s'arrêter. Le rouvrir à chaque phrase
 * perdait les premiers mots.
 */
function talkMic() {
  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  let hear: ((pcm: Uint8Array) => void) | null = null;
  let between: Uint8Array[] = [];
  const close = () => {
    closeMic(stream);
    void context?.close().catch(() => undefined);
    stream = context = hear = null;
    between = [];
  };
  return {
    /** Prêt quand le premier son arrive. */
    async open() {
      if (stream?.active && context?.state === "running") return;
      close();
      const mine = (stream = await openMic());
      const sound = (context = new AudioContext());
      void sound.resume();
      await sound.audioWorklet.addModule("/audio/micro.js");
      const tap = new AudioWorkletNode(sound, "micro", { numberOfOutputs: 0 });
      const change = resampler(sound.sampleRate, DICTATION_SAMPLE_RATE);
      let kept = 0;
      const first = new Promise<true>((resolve) => {
        tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          if (stream !== mine) return;
          resolve(true);
          const pcm = pcm16Bytes(change.push(data));
          if (hear) return hear(pcm);
          if (between.length === 0) kept = 0;
          between.push(pcm);
          kept += pcm.byteLength;
          while (kept > BETWEEN) kept -= between.shift()?.byteLength ?? kept;
        };
      });
      sound.createMediaStreamSource(mine).connect(tap);
      if (!(await Promise.race([first, wait(MUTE_MS)]))) {
        close();
        throw new Error("Micro muet");
      }
    },
    /** Donne le son à la phrase, en commençant par celui d'entre-deux. */
    listen(to: (pcm: Uint8Array) => void) {
      hear = to;
      for (const pcm of between.splice(0)) to(pcm);
    },
    /** Entre deux phrases ; sans effet si une autre a pris la suite. */
    rest(from: (pcm: Uint8Array) => void) {
      if (hear === from) hear = null;
    },
    /** Sa voix à elle vient de finir : ce que le micro en a repris ne compte pas. */
    forget() {
      between = [];
    },
    hears: (what: (pcm: Uint8Array) => void) => hear === what,
    close,
  };
}

/** Au-delà, on l'écoute sans attendre la réponse : ses premiers mots comptent. */
const RIGHT_MS = 400;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const refused = (error: unknown): "micro" => {
  if (error instanceof MicError) return "micro";
  throw error;
};

/** Ordinateur : le micro reste ouvert d'une phrase à l'autre. L'iPhone, lui, baisse la voix. */
const keepsMic = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/** Se parler (`createTalk`) : le micro du navigateur, la transcription et la voix choisie. */
export function talkDevice(
  onLevel: (level: number) => void,
  voice: SecretaryVoiceKey,
): TalkDevice<Promise<Written>> & { close(): void } {
  const mic = talkMic();
  let closed = false;
  let awake = false;
  return {
    async listen() {
      if (!dictationSupported() || typeof AudioWorkletNode === "undefined") return "absent";
      if (!awake) wakeAgent(createClient());
      awake = true;
      // Avant le micro : inutile de le demander pour une conversation que la formule ne comprend pas.
      if ((await Promise.race([voiceIncluded(), wait(RIGHT_MS)])) === false) return "formule";
      try {
        void readyHums(voice);
        await mic.open();
        if (closed) {
          mic.close();
          return "absent";
        }
        const phrase = openPhrase({
          write,
          onLevel,
          release(done) {
            // Abandonnée alors qu'une autre l'a remplacée : le micro n'est plus à elle.
            if (!mic.hears(phrase.push)) return;
            if (done && keepsMic()) mic.rest(phrase.push);
            else mic.close();
          },
        });
        mic.listen(phrase.push);
        void voiceIncluded().then((included) => {
          if (!included) phrase.refuse();
        });
        return phrase.handle;
      } catch (error) {
        return refused(error);
      }
    },
    understand: (phrase) => phrase,
    async speak(lines, signal) {
      const mute = await speak(lines, signal, voice);
      mic.forget();
      return mute;
    },
    close() {
      closed = true;
      mic.close();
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
