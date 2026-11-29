"use client";

import type Vapi from "@vapi-ai/web";
import {
  TRAINING_MIN_TURNS_FOR_REVIEW,
  trainingTurnCount,
  type TrainingMessage,
  type TrainingPersona,
  type TrainingReview,
} from "@menao/core";
import { LoaderCircle, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { invokeFunction } from "@/lib/project/client";
import { createClient } from "@/lib/supabase/client";
import { invokeTraining, ReviewCard } from "../training-simulator";

const t = fr.commercialCoach.voice;
const tt = fr.commercialTraining;
const PUBLIC_KEY = env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;

/** L'entraînement à voix haute est proposé si la clé publique de Vapi est configurée. */
export const voiceTrainingAvailable = Boolean(PUBLIC_KEY);

type State = "idle" | "connecting" | "live" | "reviewing" | "done";

/** Message de transcription final envoyé par Vapi au navigateur. */
function transcriptOf(message: unknown): TrainingMessage | null {
  if (!message || typeof message !== "object") return null;
  const m = message as {
    type?: string;
    transcriptType?: string;
    role?: string;
    transcript?: string;
  };
  if (m.type !== "transcript" || m.transcriptType !== "final" || !m.transcript?.trim()) return null;
  return { role: m.role === "assistant" ? "artisan" : "commercial", text: m.transcript.trim() };
}

/**
 * Entraînement à voix haute (F-198, ADR 0398) : l'IA joue l'artisan au téléphone (Vapi, même
 * technologie que Manon). Minutes réservées par le serveur ; l'échange reste dans la page, puis le
 * coach habituel note sur 20. Rien n'est enregistré, seule la note est gardée.
 */
export function VoiceTraining({
  persona,
  onRestart,
  onChange,
}: {
  persona: TrainingPersona;
  onRestart: () => void;
  onChange: () => void;
}) {
  const [state, setState] = useState<State>("idle");
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [last, setLast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<TrainingReview | null>(null);
  const vapi = useRef<Vapi | null>(null);
  const history = useRef<TrainingMessage[]>([]);
  const usage = useRef<string | null>(null);
  const startedAt = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      void vapi.current?.stop();
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  async function finish() {
    if (timer.current) clearInterval(timer.current);
    const elapsed = startedAt.current ? Math.round((Date.now() - startedAt.current) / 1000) : 0;
    if (usage.current) {
      void invokeFunction(createClient(), "commercial-copilot", {
        action: "voice_end",
        usageId: usage.current,
        seconds: elapsed,
      });
      usage.current = null;
    }
    if (trainingTurnCount(history.current) < TRAINING_MIN_TURNS_FOR_REVIEW) {
      setError(t.tooShort);
      setState("done");
      return;
    }
    setState("reviewing");
    const { result, error: failure } = await invokeTraining({
      action: "coach",
      persona,
      history: history.current,
    });
    if (failure || !("review" in result)) {
      setError(failure ?? tt.errors.unavailable);
      setState("done");
      return;
    }
    setReview(result.review as TrainingReview);
    setState("done");
  }

  async function start() {
    setError(null);
    setState("connecting");
    const prepared = await invokeFunction<{
      status: string;
      assistantId?: string;
      usageId?: string;
      maxSeconds?: number;
      variables?: Record<string, string>;
    }>(createClient(), "commercial-copilot", { action: "voice_start", persona });
    if (
      prepared.status !== "ok" ||
      !("assistantId" in prepared) ||
      !prepared.assistantId ||
      !PUBLIC_KEY
    ) {
      setError(t.errors[prepared.status] ?? t.errors.unavailable ?? null);
      setState("idle");
      return;
    }
    usage.current = prepared.usageId ?? null;
    history.current = [];
    try {
      const { default: VapiClient } = await import("@vapi-ai/web");
      const client = new VapiClient(PUBLIC_KEY, undefined, { avoidEval: true });
      client.on("call-start", () => {
        startedAt.current = Date.now();
        setState("live");
        timer.current = setInterval(
          () => setSeconds(Math.round((Date.now() - (startedAt.current ?? Date.now())) / 1000)),
          1000,
        );
      });
      client.on("call-end", () => void finish());
      client.on("message", (message: unknown) => {
        const line = transcriptOf(message);
        if (!line) return;
        history.current = [...history.current, line];
        if (line.role === "artisan") setLast(line.text);
      });
      client.on("error", () => {
        setError(t.errors.unavailable ?? null);
      });
      vapi.current = client;
      const call = await client.start(prepared.assistantId, {
        variableValues: prepared.variables,
        maxDurationSeconds: prepared.maxSeconds,
      });
      if (!call) {
        setError(t.errors.unavailable ?? null);
        setState("idle");
      }
    } catch {
      setError(t.errors.denied ?? null);
      setState("idle");
    }
  }

  const label = tt.personas[persona]?.label ?? persona;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  if (review) return <ReviewCard review={review} onRestart={onRestart} onChange={onChange} />;

  return (
    <section className="flex flex-col items-center gap-4 rounded-card bg-[linear-gradient(170deg,#12182e_0%,#1f2a52_60%,#2c3f86_100%)] px-5 py-8 text-white">
      <span className="text-[0.8125rem] font-semibold opacity-70">{t.live}</span>
      <b className="text-2xl tracking-tight">{label}</b>
      <span className="text-sm opacity-80">{tt.personas[persona]?.description}</span>
      {state === "live" && <b className="text-xl tabular-nums opacity-90">{clock}</b>}
      {last && state === "live" && (
        <p className="w-full rounded-card bg-white/8 px-4 py-3 text-[0.90625rem] leading-snug">
          <span className="block text-[0.71875rem] font-bold tracking-[0.06em] uppercase opacity-60">
            {t.heSaid}
          </span>
          « {last} »
        </p>
      )}
      {state === "idle" || state === "done" ? (
        <Button type="button" onClick={() => void start()} block={false}>
          <Phone aria-hidden="true" className="size-4" />
          {state === "done" ? t.again : t.start}
        </Button>
      ) : state === "connecting" || state === "reviewing" ? (
        <span className="flex items-center gap-2 text-sm opacity-85">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          {state === "connecting" ? t.connecting : t.reviewing}
        </span>
      ) : (
        <div className="flex gap-7">
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              vapi.current?.setMuted(next);
              setMuted(next);
            }}
            className="flex flex-col items-center gap-2 text-xs opacity-85"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-white/14">
              {muted ? (
                <MicOff aria-hidden="true" className="size-6" />
              ) : (
                <Mic aria-hidden="true" className="size-6" />
              )}
            </span>
            {muted ? t.unmute : t.mute}
          </button>
          <button
            type="button"
            onClick={() => void vapi.current?.stop()}
            className="flex flex-col items-center gap-2 text-xs opacity-85"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-[#e5484d]">
              <PhoneOff aria-hidden="true" className="size-6" />
            </span>
            {t.hangUp}
          </button>
        </div>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-center text-xs opacity-60">{t.aloudHint}</p>
    </section>
  );
}
