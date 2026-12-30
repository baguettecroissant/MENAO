"use client";

import { MAX_DICTATION_SECONDS } from "@menao/core";
import { AudioLines, LoaderCircle, Mic } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { dictationSupported, recordingToWav } from "@/lib/project/dictation";
import { useMicLevel } from "@/lib/project/use-mic-level";
import { MicLevel } from "./mic-level";

export type DictationState = "idle" | "listening" | "transcribing";

type DefaultLabels = typeof fr.search.dictation;

/** Libellés et messages de la dictée (par défaut, ceux de la saisie du besoin). */
export type DictationLabels = {
  [K in keyof DefaultLabels]: DefaultLabels[K] extends (...args: infer A) => string
    ? (...args: A) => string
    : string;
};

/**
 * Dictée (F-05) : bouton micro rond des maquettes ; « Écoute… » puis texte inséré. Réutilisée par
 * le compte rendu du commercial (ADR 0223), avec ses propres libellés.
 */
export function DictationButton({
  onText,
  onError,
  onStateChange,
  labels: t = fr.search.dictation,
  look = "default",
  object,
}: {
  onText: (text: string) => void;
  onError: (message: string | null) => void;
  onStateChange?: (state: DictationState) => void;
  labels?: DictationLabels;
  /**
   * « search » : page de saisie (F-271) : 48 px plein sur téléphone, 44 px bleu doux ensuite ;
   * « quiet » : recherche de l'accueil (F-01), habillée par `search-box.css` ;
   * « object » : l'objet donné dans `object`, à toucher (ADR 0538) ;
   * « field » : bleu doux, posé dans le champ d'une nouvelle de chantier (F-454) ;
   * « soft » : discret, à côté du bouton « Parler » de l'assistante (F-485).
   */
  look?: "default" | "search" | "quiet" | "object" | "field" | "soft";
  object?: ReactNode;
}) {
  const [state, setStateRaw] = useState<DictationState>("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  // Flux du micro pendant la dictée : niveau affiché et silence prolongé signalé.
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const mic = useMicLevel(micStream);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const setState = (next: DictationState) => {
    setStateRaw(next);
    onStateChange?.(next);
  };

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function start() {
    onError(null);
    if (!dictationSupported()) return onError(t.unsupported);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return onError(t.denied);
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    recorder.current = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setMicStream(null);
      if (timer.current) clearInterval(timer.current);
      void transcribe(new Blob(chunks, { type: rec.mimeType }));
    };
    rec.start();
    setMicStream(stream);
    setSeconds(0);
    setState("listening");
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  // Dictée limitée à 2 minutes.
  useEffect(() => {
    if (state === "listening" && seconds >= MAX_DICTATION_SECONDS) {
      onError(t.limit);
      stop();
    }
  }, [state, seconds, onError, t.limit]);

  async function transcribe(recording: Blob) {
    setState("transcribing");
    try {
      const audio = await recordingToWav(recording);
      // Rien de capté (micro coupé, mauvais micro) : ni session ni transcription.
      if (audio.silent) return onError(t.silent);
      const session = await ensureSession();
      if (!session) return onError(fr.search.errors.session);
      const result = await invokeFunction<{ status: string; text?: string }>(
        session.supabase,
        "transcribe",
        { audio: audio.base64 },
      );
      if (result.status === "ok" && "text" in result && result.text) onText(result.text);
      else onError(result.status === "rate_limited" ? t.rate_limited : t.failed);
    } catch {
      onError(t.failed);
    } finally {
      setState("idle");
    }
  }

  const listening = state === "listening";
  const label =
    state === "transcribing"
      ? t.transcribing
      : listening
        ? `${t.listening(seconds)} — ${t.stop}`
        : t.start;
  return (
    <div className={`flex items-center ${look === "object" ? "flex-col-reverse gap-3" : "gap-2"}`}>
      {state !== "idle" && (
        <span
          aria-live="polite"
          className={`flex items-center gap-1.5 text-xs font-medium ${
            listening && mic.quiet ? "text-warning" : "text-primary-strong"
          }`}
        >
          {listening && <MicLevel level={mic.level} />}
          {state === "transcribing" ? t.transcribing : mic.quiet ? t.quiet : t.listening(seconds)}
        </span>
      )}
      <span className="relative inline-flex">
        {/* Halo animé derrière le bouton : le bouton lui-même reste immobile (clic, lecteurs d'écran). */}
        {listening && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-primary/40 motion-reduce:hidden"
          />
        )}
        <button
          type="button"
          onClick={listening ? stop : start}
          disabled={state === "transcribing"}
          aria-pressed={listening}
          aria-label={label}
          title={label}
          data-listening={listening ? "" : undefined}
          className={`inline-flex items-center justify-center rounded-full transition-colors focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none disabled:opacity-70 ${
            look === "object"
              ? `size-36 bg-surface shadow-card hover:shadow-[0_10px_28px_rgb(17_23_40/0.12)] ${listening ? "ring-4 ring-primary" : ""}`
              : look === "quiet"
                ? "qb-tool"
                : look === "search"
                  ? listening
                    ? "size-12 bg-primary-hover text-primary-foreground sm:size-11"
                    : "size-12 bg-primary text-primary-foreground hover:bg-primary-hover sm:size-11 sm:bg-primary-soft sm:text-primary-strong sm:hover:bg-primary sm:hover:text-primary-foreground"
                  : look === "soft"
                    ? listening
                      ? "size-12 bg-primary-hover text-primary-foreground"
                      : "size-12 bg-background text-foreground hover:bg-primary-soft"
                    : listening
                      ? "size-10 bg-primary-hover text-primary-foreground"
                      : look === "field"
                        ? "size-10 bg-primary-soft text-ink hover:bg-primary hover:text-primary-foreground"
                        : "size-10 bg-primary text-primary-foreground hover:bg-primary-hover"
          }`}
        >
          {look === "object" ? (
            <span className={state === "transcribing" ? "animate-pulse" : undefined}>{object}</span>
          ) : state === "transcribing" ? (
            <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
          ) : listening ? (
            <AudioLines aria-hidden="true" className="size-5" />
          ) : (
            <Mic aria-hidden="true" className="size-5" />
          )}
        </button>
      </span>
    </div>
  );
}
