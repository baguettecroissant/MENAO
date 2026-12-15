"use client";

import {
  DICTATION_LANGUAGES,
  type DictationLanguage,
  MAX_DICTATION_SECONDS,
  VOICE_MAX_LINES,
  type VoiceExistingLine,
  type VoiceLine,
  formatQuantity,
  isDictationLanguage,
} from "@menao/core";
import { Check, Globe, LoaderCircle, Mic, Pause, Save, Sparkles, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { MicLevel } from "@/components/project/mic-level";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveDictation } from "@/lib/artisan/quote-actions";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { dictationSupported, recordingToWav } from "@/lib/project/dictation";
import { useMicLevel } from "@/lib/project/use-mic-level";

const t = fr.pro.quote.dictation;
const tl = t.language;
const tr = t.review;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

type Phase = "idle" | "recording" | "transcribing";

/** Réponse de quote-from-voice, à vérifier avant d'appliquer (F-292). */
type Proposal = {
  lines: VoiceLine[];
  removes: number[];
  language: string | null;
  translation: string | null;
  transcript: string;
};

/**
 * Dictée intelligente (F-19), maquettes « Dictez votre devis » : enregistrement par étapes
 * (2 minutes au total), chaque étape transcrite et ajoutée au texte (modifiable), puis lignes
 * proposées par quote-from-voice. Les lignes déjà au devis partent avec la dictée : « Passer à
 * 11,4 m² » modifie la ligne au lieu d'en ajouter une (F-265). Dictée multilingue (F-292, maquette
 * du lot 112) : langue réglée par l'entreprise ou automatique, changements cochés à vérifier
 * (ajout, modification, retrait, prix repris) avant d'appliquer, phrase d'origine et traduction.
 */
export function QuoteDictation({
  chantierId,
  savedTranscript,
  defaultVatBp,
  existing,
  onLines,
  context = "devis",
}: {
  chantierId: string;
  /**
   * Avenant (lot 112 F1, ADR 0488) : les lignes envoyées sont celles du devis signé, la dictée est
   * gardée avec l'avenant (pas de bouton « Enregistrer la dictée » du devis).
   */
  context?: "devis" | "avenant";
  savedTranscript: string | null;
  defaultVatBp: number;
  /** Lignes du devis, dans l'ordre : `replaces` des lignes reçues y renvoie. */
  existing: readonly VoiceExistingLine[];
  /** Lignes cochées, et lignes du devis à retirer (index à partir de 0) ; texte et langue dictés. */
  onLines: (
    lines: VoiceLine[],
    removes: number[],
    dictation: { transcript: string; language: string | null },
  ) => void;
}) {
  const id = useId();
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState(savedTranscript ?? "");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, startSaving] = useTransition();
  const [language, setLanguage] = useState<DictationLanguage | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  // Changements décochés : « l0 », « l1 »… pour les lignes, « r3 » pour un retrait.
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const recorder = useRef<MediaRecorder | null>(null);
  // Flux du micro pendant l'enregistrement : niveau affiché et silence prolongé signalé.
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const mic = useMicLevel(micStream);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // Effacement pendant l'enregistrement : l'étape en cours n'est pas transcrite.
  const discarding = useRef(false);
  // Durée totale enregistrée (toutes étapes), limitée à 2 minutes.
  const elapsed = useRef(0);

  // Langue réglée par l'entreprise (lecture par l'entreprise seule, RLS).
  useEffect(() => {
    let alive = true;
    void ensureSession().then(async (session) => {
      if (!session) return;
      const { data } = await session.supabase
        .from("artisan_pricing_settings")
        .select("dictation_language")
        .maybeSingle();
      if (alive && isDictationLanguage(data?.dictation_language))
        setLanguage(data.dictation_language);
    });
    return () => {
      alive = false;
    };
  }, []);

  async function chooseLanguage(value: string) {
    const next = isDictationLanguage(value) ? value : null;
    const previous = language;
    setLanguage(next);
    const session = await ensureSession();
    const { error: failed } = session
      ? await session.supabase.rpc("artisan_set_dictation_language", { p_language: next ?? "" })
      : { error: true };
    if (failed) {
      setLanguage(previous);
      setError(tl.saveFailed);
    }
  }

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      discarding.current = true;
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function record() {
    setError(null);
    setInfo(null);
    if (!dictationSupported()) return setError(t.unsupported);
    if (elapsed.current >= MAX_DICTATION_SECONDS) return setError(t.limit);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError(t.denied);
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    recorder.current = rec;
    discarding.current = false;
    rec.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    rec.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setMicStream(null);
      if (timer.current) clearInterval(timer.current);
      if (discarding.current) return setPhase("idle");
      void transcribe(new Blob(chunks, { type: rec.mimeType }));
    };
    rec.start();
    setMicStream(stream);
    setPhase("recording");
    timer.current = setInterval(tick, 1000);
  }

  function tick() {
    elapsed.current += 1;
    setSeconds(elapsed.current);
    if (elapsed.current >= MAX_DICTATION_SECONDS) {
      setError(t.limit);
      pause();
    }
  }

  function pause() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function transcribe(recording: Blob) {
    setPhase("transcribing");
    try {
      const audio = await recordingToWav(recording);
      // Rien de capté (micro coupé, mauvais micro) : ni session ni transcription.
      if (audio.silent) return setError(t.silent);
      const session = await ensureSession();
      if (!session) return setError(t.failed);
      const result = await invokeFunction<{ status: string; text?: string }>(
        session.supabase,
        "transcribe",
        { audio: audio.base64, context: "devis", language: language ?? "auto" },
      );
      const text = result.status === "ok" && "text" in result ? result.text?.trim() : null;
      if (text) setTranscript((current) => [current.trim(), text].filter(Boolean).join(" "));
      else setError(result.status === "rate_limited" ? t.rateLimited : t.failed);
    } catch {
      setError(t.failed);
    } finally {
      setPhase("idle");
    }
  }

  function discard() {
    discarding.current = true;
    pause();
    setTranscript("");
    elapsed.current = 0;
    setSeconds(0);
    setError(null);
    setInfo(null);
  }

  function save() {
    setError(null);
    startSaving(async () => {
      const result = await saveDictation(chantierId, transcript);
      if (result.ok) setInfo(t.saved);
      else setError(result.error);
    });
  }

  async function generate() {
    setError(null);
    setInfo(null);
    setGenerating(true);
    try {
      const session = await ensureSession();
      if (!session) return setError(t.unavailable);
      const result = await invokeFunction<{
        status: string;
        lines?: VoiceLine[];
        removes?: number[];
        language?: string | null;
        translation?: string | null;
      }>(session.supabase, "quote-from-voice", {
        chantierId,
        transcript,
        defaultVatBp,
        ...(context === "avenant" ? { context } : {}),
        lines: existing.slice(0, VOICE_MAX_LINES).map((l) => ({
          designation: l.designation,
          quantityMilli: l.quantityMilli,
          unit: l.unit,
          unitPriceHtCents: l.unitPriceHtCents,
        })),
      });
      const ok = result.status === "ok" && "lines" in result ? result : null;
      const lines = ok?.lines ?? [];
      const removes = (ok?.removes ?? []).filter((i) => existing[i]);
      if (lines.length || removes.length) {
        setSkipped(new Set());
        setProposal({
          lines,
          removes,
          language: ok?.language ?? null,
          translation: ok?.translation ?? null,
          transcript,
        });
      } else
        setError(
          result.status === "empty"
            ? t.empty
            : result.status === "rate_limited"
              ? t.rateLimited
              : t.unavailable,
        );
    } catch {
      setError(t.unavailable);
    } finally {
      setGenerating(false);
    }
  }

  const recording = phase === "recording";
  const busy = phase !== "idle" || generating;
  const hasText = transcript.trim().length > 0;

  if (proposal) {
    const chosen = proposal.lines.filter((_, i) => !skipped.has(`l${i}`));
    const removing = proposal.removes.filter((i) => !skipped.has(`r${i}`));
    const count = chosen.length + removing.length;
    const toggle = (key: string) =>
      setSkipped((current) => {
        const next = new Set(current);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    const spoken = proposal.language ? (tl.detected[proposal.language] ?? null) : null;
    return (
      <div className="flex flex-col gap-4">
        {proposal.translation && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {tr.said(spoken)}
            </p>
            <p className="rounded-xl border border-border bg-background px-3.5 py-3 text-sm italic">
              « {proposal.transcript.trim()} »
            </p>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {tr.understood}
            </p>
            <p className="text-sm text-label">{proposal.translation}</p>
          </div>
        )}
        <div className="flex flex-col">
          <p className="pb-1.5 text-[0.9375rem] font-semibold">
            {tr.title(proposal.lines.length + proposal.removes.length)}
          </p>
          <ul className="flex flex-col">
            {proposal.lines.map((line, i) => {
              const key = `l${i}`;
              const tag = line.replaces === undefined ? tr.added : tr.updated;
              const price =
                line.priceSource === "bibliotheque"
                  ? tr.libraryPrice
                  : line.priceSource === "devis"
                    ? tr.quotePrice
                    : line.keepPrice
                      ? tr.keepPrice
                      : line.unitPriceHtCents === 0
                        ? tr.toPrice
                        : null;
              return (
                <ReviewRow
                  key={key}
                  checked={!skipped.has(key)}
                  onToggle={() => toggle(key)}
                  designation={line.designation}
                  tag={tag}
                  tone={line.replaces === undefined ? "added" : "updated"}
                  detail={`${formatQuantity(line.quantityMilli)} ${fr.pro.quote.unitsShort[line.unit]}${
                    line.keepPrice ? "" : ` × ${money(line.unitPriceHtCents)}`
                  }`}
                  price={price}
                  priceTone={
                    line.priceSource
                      ? "taken"
                      : line.unitPriceHtCents === 0 && !line.keepPrice
                        ? "missing"
                        : "plain"
                  }
                  amount={
                    line.keepPrice
                      ? null
                      : money(Math.round((line.quantityMilli * line.unitPriceHtCents) / 1000))
                  }
                />
              );
            })}
            {proposal.removes.map((index) => {
              const key = `r${index}`;
              const line = existing[index];
              if (!line) return null;
              return (
                <ReviewRow
                  key={key}
                  checked={!skipped.has(key)}
                  onToggle={() => toggle(key)}
                  designation={line.designation}
                  tag={tr.removed}
                  tone="removed"
                  detail={`${formatQuantity(line.quantityMilli)} ${fr.pro.quote.unitsShort[line.unit]}`}
                  price={null}
                  priceTone="plain"
                  amount={null}
                />
              );
            })}
          </ul>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            block={false}
            className="shrink-0"
            onClick={() => setProposal(null)}
          >
            <Mic aria-hidden="true" className="size-4" />
            {tr.redo}
          </Button>
          <Button
            type="button"
            block={false}
            className="flex-1 whitespace-nowrap"
            onClick={() =>
              count
                ? onLines(chosen, removing, {
                    transcript: proposal.transcript,
                    language: proposal.language,
                  })
                : setError(tr.none)
            }
          >
            <Check aria-hidden="true" className="size-4" />
            {tr.apply(count)}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-start gap-2 text-xs text-primary-strong">
        <Sparkles aria-hidden="true" className="mt-px size-3.5 shrink-0" />
        {t.example}
      </p>

      <div className="flex items-center gap-3 rounded-xl bg-primary-soft px-3 py-2.5">
        <Globe aria-hidden="true" className="size-4 shrink-0 text-primary-strong" />
        <label htmlFor={`${id}-langue`} className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold">{tl.label}</span>
          <span className="text-xs text-label">{tl.hint}</span>
        </label>
        <select
          id={`${id}-langue`}
          value={language ?? "auto"}
          onChange={(event) => void chooseLanguage(event.target.value)}
          disabled={busy}
          className="min-h-9 rounded-pill border border-border bg-surface px-3 text-sm font-semibold"
        >
          <option value="auto">{tl.auto}</option>
          {DICTATION_LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {tl.names[code]}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-label={recording ? t.recording : t.timer(seconds, MAX_DICTATION_SECONDS)}
          aria-valuemin={0}
          aria-valuemax={MAX_DICTATION_SECONDS}
          aria-valuenow={seconds}
          className="h-1.5 flex-1 overflow-hidden rounded-pill bg-border"
        >
          <div
            className="h-full rounded-pill bg-primary transition-[width]"
            style={{ width: `${Math.min(100, (seconds / MAX_DICTATION_SECONDS) * 100)}%` }}
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {t.timer(seconds, MAX_DICTATION_SECONDS)}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-texte`} className="sr-only">
          {t.transcriptLabel}
        </label>
        <textarea
          id={`${id}-texte`}
          value={transcript}
          onChange={(event) => setTranscript(event.target.value)}
          maxLength={5000}
          rows={6}
          placeholder={t.placeholder}
          className={`${inputClasses} min-h-36 py-3 leading-relaxed`}
        />
      </div>

      <div className="flex items-center justify-center gap-6">
        <button
          type="button"
          onClick={discard}
          disabled={!hasText && !recording && seconds === 0}
          aria-label={t.discard}
          className="inline-flex size-10 items-center justify-center rounded-full bg-danger text-primary-foreground hover:opacity-90 focus-visible:ring-4 focus-visible:ring-danger/25 focus-visible:outline-none disabled:bg-border-strong"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <span className="relative inline-flex">
          {recording && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-primary/40 motion-reduce:hidden"
            />
          )}
          <button
            type="button"
            onClick={recording ? pause : record}
            disabled={phase === "transcribing" || generating}
            aria-pressed={recording}
            aria-label={recording ? t.pause : seconds > 0 ? t.resume : t.record}
            className="inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none disabled:opacity-70"
          >
            {phase === "transcribing" ? (
              <LoaderCircle aria-hidden="true" className="size-6 animate-spin" />
            ) : recording ? (
              <Pause aria-hidden="true" className="size-6" />
            ) : (
              <Mic aria-hidden="true" className="size-6" />
            )}
          </button>
        </span>
      </div>
      <p
        aria-live="polite"
        className={`flex min-h-4 items-center justify-center gap-2 text-center text-xs ${
          recording && mic.quiet ? "font-medium text-warning" : "text-muted-foreground"
        }`}
      >
        {recording && <MicLevel level={mic.level} />}
        {phase === "transcribing"
          ? t.transcribing
          : recording
            ? mic.quiet
              ? t.quiet
              : t.recording
            : ""}
      </p>

      {error && <Alert tone="error">{error}</Alert>}
      {info && <Alert tone="success">{info}</Alert>}

      {context === "devis" && (
        <div className="flex flex-col items-center gap-1 text-center">
          <button
            type="button"
            onClick={save}
            disabled={!hasText || busy || saving}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-pill px-3 text-sm font-medium text-primary-strong hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:text-subtle-foreground disabled:hover:bg-transparent"
          >
            {t.save}
            <Save aria-hidden="true" className="size-4" />
          </button>
          <p className="text-xs text-muted-foreground">{t.saveHint}</p>
        </div>
      )}

      <Button type="button" size="lg" onClick={generate} disabled={!hasText || busy}>
        {generating ? t.generating : t.generate}
      </Button>
    </div>
  );
}

const TONES = {
  added: "bg-success-soft text-success",
  updated: "bg-primary-soft text-primary-strong",
  removed: "bg-danger-soft text-danger",
} as const;

/** Changement proposé par la dictée, coché par défaut. */
function ReviewRow({
  checked,
  onToggle,
  designation,
  tag,
  tone,
  detail,
  price,
  priceTone,
  amount,
}: {
  checked: boolean;
  onToggle: () => void;
  designation: string;
  tag: string;
  tone: keyof typeof TONES;
  detail: string;
  price: string | null;
  priceTone: "taken" | "missing" | "plain";
  amount: string | null;
}) {
  return (
    <li className="border-t border-border first:border-t-0">
      <label className="flex cursor-pointer items-center gap-3 py-2.5">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          aria-label={tr.pick(designation)}
          className="size-5 shrink-0 accent-primary"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span
            className={`text-sm font-semibold ${tone === "removed" ? "text-muted-foreground line-through" : ""}`}
          >
            {designation}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className={`rounded-pill px-2 py-0.5 font-semibold ${TONES[tone]}`}>{tag}</span>
            <span>{detail}</span>
            {price && (
              <span
                className={
                  priceTone === "taken"
                    ? "font-semibold text-warning"
                    : priceTone === "missing"
                      ? "font-semibold text-danger"
                      : ""
                }
              >
                · {price}
              </span>
            )}
          </span>
        </span>
        {amount && <span className="text-sm font-semibold whitespace-nowrap">{amount}</span>}
      </label>
    </li>
  );
}
