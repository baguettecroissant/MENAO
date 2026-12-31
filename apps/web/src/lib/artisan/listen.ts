"use client";

import {
  hearTalk,
  levelFromRms,
  MAX_DICTATION_SECONDS,
  NEW_EAR,
  rms,
  type TalkDevice,
  type TalkHeard,
  type VisitDevice,
} from "@menao/core";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { createClient } from "@/lib/supabase/client";
import { dictationSupported, recordingToWav } from "@/lib/project/dictation";
import { wakeAgent } from "./agent-client";
import { speak, voiceIncluded } from "./assistant-voice";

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
 * Écoute une phrase : s'arrête toute seule au silence (`hearTalk`). `onLevel` : force de la voix, de 0
 * à 1. `until` remplace la fin de phrase (récit d'une visite, coupé en morceaux).
 */
async function openEar({
  stream,
  onLevel,
  until,
}: {
  stream: MediaStream;
  onLevel: (level: number) => void;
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
      "transcribe",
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

/** Se parler (`createTalk`) avec le micro et la transcription du navigateur, et la voix choisie. */
export const talkDevice = (onLevel: (level: number) => void): TalkDevice<Blob> => ({
  async listen() {
    if (!dictationSupported()) return "absent";
    wakeAgent(createClient());
    // Avant le micro : inutile de le demander pour une conversation que la formule ne comprend pas.
    if ((await Promise.race([voiceIncluded(), wait(RIGHT_MS)])) === false) return "formule";
    try {
      const stream = await openMic();
      const ear = await openEar({ stream, onLevel });
      // Micro rendu à chaque phrase : l'iPhone baisse la voix tant qu'il est ouvert.
      void ear.recording.finally(() => closeMic(stream));
      const refusal = new Promise<"formule">((resolve) => {
        void voiceIncluded().then((included) => {
          if (included) return;
          resolve("formule");
          ear.drop();
        });
      });
      return { ...ear, recording: Promise.race([refusal, ear.recording]) };
    } catch (error) {
      return refused(error);
    }
  },
  understand,
  speak,
});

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
