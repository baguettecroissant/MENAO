"use client";

import { VOICE_MAX_SECONDS, formatVoiceDuration, voiceDuration } from "@menao/core";
import { Mic, Pause, Play, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fr } from "@/i18n/fr";

const t = fr.messages.voice;

/** Formats essayés dans l'ordre : AAC d'abord (lisible partout, iPhone compris), WebM sinon. */
const RECORDING_TYPES = [
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/webm",
];

/**
 * Lecteur d'un vocal (F-331) : bouton lecture, barre d'avancement et durée. Le fichier est servi
 * par une URL signée ; il n'est chargé qu'à la première lecture.
 */
export function VoicePlayer({
  url,
  durationSeconds,
  mine,
}: {
  url: string | null;
  durationSeconds: number | null;
  mine: boolean;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const total = durationSeconds ?? 0;

  useEffect(() => () => audio.current?.pause(), []);

  function toggle() {
    if (!url) return;
    if (!audio.current) {
      const el = new Audio(url);
      el.addEventListener("timeupdate", () =>
        setProgress(el.duration > 0 ? el.currentTime / el.duration : 0),
      );
      el.addEventListener("ended", () => {
        setPlaying(false);
        setProgress(0);
      });
      el.addEventListener("pause", () => setPlaying(false));
      el.addEventListener("play", () => setPlaying(true));
      el.addEventListener("error", () => {
        setFailed(true);
        setPlaying(false);
      });
      audio.current = el;
    }
    if (audio.current.paused) void audio.current.play().catch(() => setFailed(true));
    else audio.current.pause();
  }

  const tone = mine
    ? "rounded-br-md bg-foreground text-surface"
    : "rounded-bl-md border border-border bg-surface text-foreground";
  return (
    <div className={`flex w-64 max-w-full flex-col gap-1 rounded-[1.125rem] px-3 py-2.5 ${tone}`}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          disabled={!url || failed}
          aria-label={playing ? t.pause : t.play}
          className={`flex size-10 shrink-0 items-center justify-center rounded-full focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-50 ${
            mine ? "bg-surface text-foreground" : "bg-foreground text-surface"
          }`}
        >
          {playing ? (
            <Pause aria-hidden="true" className="size-4" />
          ) : (
            <Play aria-hidden="true" className="ml-0.5 size-4" />
          )}
        </button>
        <div
          aria-hidden="true"
          className={`h-1.5 flex-1 overflow-hidden rounded-full ${mine ? "bg-surface/30" : "bg-border"}`}
        >
          <div
            className={`h-full rounded-full ${mine ? "bg-surface" : "bg-foreground"}`}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <span className="text-xs font-semibold tabular-nums">{formatVoiceDuration(total)}</span>
      </div>
      {failed && <span className="text-xs">{t.unavailable}</span>}
    </div>
  );
}

type RecorderState =
  { step: "idle" } | { step: "recording"; startedAt: number } | { step: "sending" };

/**
 * Enregistrement d'un vocal (F-331) : un toucher sur le micro lance l'enregistrement, « Arrêter et
 * envoyer » l'envoie, la croix l'annule. Arrêt automatique à 2 minutes.
 */
export function VoiceRecorder({
  onRecorded,
  onActiveChange,
  disabled = false,
}: {
  /** Vocal terminé : renvoie l'erreur à afficher, sinon null. */
  onRecorded: (blob: Blob, durationSeconds: number) => Promise<string | null>;
  /** Enregistrement en cours : la barre d'écriture laisse la place au minuteur. */
  onActiveChange?: (active: boolean) => void;
  disabled?: boolean;
}) {
  const [state, setState] = useState<RecorderState>({ step: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const cancelled = useRef(false);
  const startedAt = useRef(0);

  useEffect(() => {
    if (state.step !== "recording") return;
    const timer = setInterval(() => {
      const seconds = (Date.now() - state.startedAt) / 1000;
      setElapsed(seconds);
      if (seconds >= VOICE_MAX_SECONDS) recorder.current?.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [state]);

  useEffect(
    () => () => {
      cancelled.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );

  async function start() {
    setError(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(t.unsupported);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t.denied);
      return;
    }
    const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    cancelled.current = false;
    rec.addEventListener("dataavailable", (e) => {
      if (e.data.size > 0) chunks.current.push(e.data);
    });
    rec.addEventListener("stop", () => {
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      if (cancelled.current) {
        setState({ step: "idle" });
        onActiveChange?.(false);
        return;
      }
      const duration = voiceDuration((Date.now() - startedAt.current) / 1000);
      const blob = new Blob(chunks.current, { type: rec.mimeType || mimeType || "audio/mp4" });
      if (duration === null || blob.size === 0) {
        setState({ step: "idle" });
        onActiveChange?.(false);
        return;
      }
      setState({ step: "sending" });
      void onRecorded(blob, duration).then((message) => {
        setError(message);
        setState({ step: "idle" });
        onActiveChange?.(false);
      });
    });
    recorder.current = rec;
    startedAt.current = Date.now();
    rec.start(1000);
    setElapsed(0);
    setState({ step: "recording", startedAt: startedAt.current });
    onActiveChange?.(true);
  }

  function stop(cancel: boolean) {
    cancelled.current = cancel;
    recorder.current?.stop();
  }

  if (state.step === "recording" || state.step === "sending") {
    const sending = state.step === "sending";
    return (
      <div className="flex min-h-12 flex-1 items-center gap-2">
        <button
          type="button"
          onClick={() => stop(true)}
          disabled={sending}
          aria-label={t.cancel}
          className="flex size-12 shrink-0 items-center justify-center rounded-full border border-border-strong text-muted-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <p
          role="status"
          className="flex min-h-12 flex-1 items-center gap-2 rounded-[1.5rem] bg-background px-4 text-sm"
        >
          {!sending && (
            <span aria-hidden="true" className="size-2.5 animate-pulse rounded-full bg-danger" />
          )}
          <span className="font-semibold tabular-nums">{formatVoiceDuration(elapsed)}</span>
          <span className="text-muted-foreground">
            {sending ? t.sending : `${t.recording} · ${t.max}`}
          </span>
        </p>
        <button
          type="button"
          onClick={() => stop(false)}
          disabled={sending}
          aria-label={t.stop}
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-50"
        >
          <Send aria-hidden="true" className="size-5" />
        </button>
      </div>
    );
  }
  return (
    <>
      {error && (
        <p role="alert" className="basis-full text-xs text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void start()}
        disabled={disabled}
        aria-label={t.record}
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-50"
      >
        <Mic aria-hidden="true" className="size-5" />
      </button>
    </>
  );
}
