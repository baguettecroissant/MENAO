"use client";

import {
  DICTATION_LANGUAGES,
  type DictationLanguage,
  MAX_DICTATION_SECONDS,
  VOICE_MAX_LINES,
  type VoiceExistingLine,
  type VoiceLine,
  type VoicePriceSource,
  formatQuantity,
  isDictationLanguage,
} from "@menao/core";
import { Check, ChevronDown, Globe, LoaderCircle, Mic, Pause, Save, Trash2 } from "lucide-react";
import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { LogoMark } from "@/components/brand/logo";
import { DrawerFooter } from "@/components/drawer";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { SaveQuoteResult } from "@/lib/artisan/quote-actions";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { dictationSupported, recordingToWav } from "@/lib/project/dictation";
import { useMicLevel } from "@/lib/project/use-mic-level";

const t = fr.pro.quote.dictation;
const tl = t.language;
const tr = t.review;
/** D'où vient un prix qui n'a pas été dicté. */
const PRICE_SOURCES: Record<VoicePriceSource, string> = {
  bibliotheque: tr.libraryPrice,
  devis: tr.quotePrice,
  menao: tr.menaoPrice,
};
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

/** Longueur maximale du texte dicté (même contrôle en base). */
const MAX_LENGTH = 5000;
/** Une étape de l'attente toutes les 1,4 s, comme dans l'application. */
const STEP_MS = 1400;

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
 * Dictée intelligente (F-19), maquettes « Dictez votre devis » : enregistrement par prises
 * (2 minutes au total), chaque prise transcrite et ajoutée au texte (modifiable), puis lignes
 * proposées par quote-from-voice. Les lignes déjà au devis partent avec la dictée : « Passer à
 * 11,4 m² » modifie la ligne au lieu d'en ajouter une (F-265). Dictée multilingue (F-292, maquette
 * du lot 112) : langue réglée par l'entreprise ou automatique, changements cochés à vérifier
 * (ajout, modification, retrait, prix repris) avant d'appliquer, phrase d'origine et traduction.
 * F-377, comme dans l'application : micro au centre, et « Générer les lignes » arrête la prise, la
 * transcrit et propose les lignes d'un seul geste. Le texte appartient à l'écran : fermer le
 * tiroir, même pendant une prise, ne le perd pas.
 */
export function QuoteDictation({
  chantierId,
  transcript,
  onTranscript,
  onSave,
  defaultVatBp,
  existing,
  onLines,
  context = "devis",
}: {
  chantierId: string;
  /** Texte dicté, gardé par l'écran. */
  transcript: string;
  onTranscript: Dispatch<SetStateAction<string>>;
  /** « Sauvegarder cet enregistrement » ; sans lui, pas de bouton (la dictée suit l'avenant). */
  onSave?: (transcript: string) => Promise<SaveQuoteResult>;
  /** Avenant (lot 112 F1, ADR 0488) : les lignes envoyées sont celles du devis signé. */
  context?: "devis" | "avenant";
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
  // Effacement pendant l'enregistrement : la prise en cours n'est pas transcrite.
  const discarding = useRef(false);
  // « Générer les lignes » pendant la prise : les lignes suivent la transcription.
  const chained = useRef(false);
  // Durée totale enregistrée (toutes les prises), limitée à 2 minutes.
  const elapsed = useRef(0);
  // Texte à jour pour la prise qui se termine (la transcription arrive plus tard).
  const said = useRef(transcript);
  useEffect(() => {
    said.current = transcript;
  }, [transcript]);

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

  // Tiroir fermé pendant une prise : elle s'arrête et son texte rejoint la dictée.
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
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
    chained.current = false;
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
      if (!text) return setError(result.status === "rate_limited" ? t.rateLimited : t.failed);
      const next = [said.current.trim(), text].filter(Boolean).join(" ").slice(0, MAX_LENGTH);
      onTranscript(next);
      if (chained.current) void generate(next);
    } catch {
      setError(t.failed);
    } finally {
      chained.current = false;
      setPhase("idle");
    }
  }

  function discard() {
    discarding.current = true;
    pause();
    onTranscript("");
    elapsed.current = 0;
    setSeconds(0);
    setError(null);
    setInfo(null);
  }

  function save() {
    if (!onSave) return;
    setError(null);
    startSaving(async () => {
      const result = await onSave(transcript);
      if (result.ok) setInfo(t.saved);
      else setError(result.error);
    });
  }

  /** Pendant la prise : elle s'arrête, se transcrit, puis les lignes arrivent. */
  function finish() {
    if (phase !== "recording") return void generate(transcript);
    chained.current = true;
    pause();
  }

  async function generate(text: string) {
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
        transcript: text,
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
          transcript: text,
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
      <div className="flex flex-1 flex-col gap-4">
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
              // Sans prix dicté ni repris : « Prix à compléter », pas « 0,00 € ».
              const priced = !line.keepPrice && line.unitPriceHtCents > 0;
              const price = line.priceSource
                ? PRICE_SOURCES[line.priceSource]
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
                    priced ? ` × ${money(line.unitPriceHtCents)}` : ""
                  }`}
                  price={price}
                  from={line.priceFrom ? tr.menaoWork(line.priceFrom) : null}
                  priceTone={
                    line.priceSource
                      ? "taken"
                      : line.unitPriceHtCents === 0 && !line.keepPrice
                        ? "missing"
                        : "plain"
                  }
                  amount={
                    priced
                      ? money(Math.round((line.quantityMilli * line.unitPriceHtCents) / 1000))
                      : null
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
        <DrawerFooter>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              block={false}
              className="shrink-0 max-sm:px-4"
              onClick={() => {
                setError(null);
                setProposal(null);
              }}
            >
              <Mic aria-hidden="true" className="size-4" />
              {tr.redo}
            </Button>
            <Button
              type="button"
              block={false}
              className="flex-1 whitespace-nowrap max-sm:px-4"
              onClick={() =>
                count
                  ? onLines(chosen, removing, {
                      transcript: proposal.transcript,
                      language: proposal.language,
                    })
                  : setError(tr.none)
              }
            >
              {tr.apply(count)}
            </Button>
          </div>
        </DrawerFooter>
      </div>
    );
  }

  const used = recording || seconds > 0 || hasText;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {context === "avenant" ? fr.pro.amendment.dictationExample : t.example}
      </p>
      <textarea
        aria-label={t.transcriptLabel}
        value={transcript}
        onChange={(event) => {
          onTranscript(event.target.value);
          setInfo(null);
        }}
        maxLength={MAX_LENGTH}
        rows={4}
        placeholder={t.placeholder}
        disabled={generating}
        className={`${inputClasses} field-sizing-content max-h-[38dvh] min-h-30 py-3 leading-relaxed`}
      />

      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <span className="justify-self-center">
          {used && (
            <button
              type="button"
              onClick={discard}
              disabled={phase === "transcribing" || generating}
              aria-label={t.discard}
              title={t.discard}
              className="inline-flex size-11 items-center justify-center rounded-full bg-background text-muted-foreground hover:bg-danger-soft hover:text-danger focus-visible:ring-4 focus-visible:ring-danger/25 focus-visible:outline-none disabled:opacity-40"
            >
              <Trash2 aria-hidden="true" className="size-5" />
            </button>
          )}
        </span>
        <span className="relative m-3 inline-flex size-20">
          {/* L'anneau suit la voix : on voit d'un coup d'œil que le micro entend. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-primary-soft transition-[scale,opacity] duration-100"
            style={{
              opacity: recording ? 1 : 0,
              scale: recording ? 1.12 + mic.level * 0.3 : 0.9,
            }}
          />
          <button
            type="button"
            ref={focusFirst}
            onClick={recording ? pause : record}
            disabled={phase === "transcribing" || generating}
            aria-pressed={recording}
            aria-label={recording ? t.pause : seconds > 0 ? t.resume : t.record}
            className="relative inline-flex size-20 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-raised transition-transform hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none active:scale-95 disabled:opacity-70"
          >
            {phase === "transcribing" ? (
              <LoaderCircle aria-hidden="true" className="size-8 animate-spin" />
            ) : recording ? (
              <Pause aria-hidden="true" className="size-8" />
            ) : (
              <Mic aria-hidden="true" className="size-8" />
            )}
          </button>
        </span>
        <span
          className={`justify-self-center text-sm tabular-nums ${recording ? "font-semibold text-primary-strong" : "text-muted-foreground"}`}
        >
          {t.timer(seconds, MAX_DICTATION_SECONDS)}
        </span>
      </div>
      <p
        aria-live="polite"
        className={`-mt-2 flex min-h-5 items-center justify-center gap-2 text-center text-sm ${
          recording && mic.quiet ? "font-medium text-warning" : "text-muted-foreground"
        }`}
      >
        {phase === "transcribing"
          ? t.transcribing
          : recording
            ? mic.quiet
              ? t.quiet
              : t.recording
            : seconds > 0
              ? t.resume
              : t.record}
      </p>

      {error && <Alert tone="error">{error}</Alert>}
      {info && <Alert tone="success">{info}</Alert>}
      {generating && <Progress />}

      <div
        className={`items-center gap-3 border-t border-border pt-4 ${generating ? "hidden" : "flex"}`}
      >
        <Globe aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <label htmlFor={`${id}-langue`} className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{tl.label}</span>
          <span className="text-xs text-muted-foreground">{tl.hint}</span>
        </label>
        <span className="relative shrink-0">
          <select
            id={`${id}-langue`}
            value={language ?? "auto"}
            onChange={(event) => void chooseLanguage(event.target.value)}
            disabled={busy}
            className="min-h-10 appearance-none rounded-pill border border-border bg-surface pr-9 pl-4 text-base font-semibold focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60 sm:text-sm"
          >
            <option value="auto">{tl.auto}</option>
            {DICTATION_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {tl.names[code]}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
        </span>
      </div>

      {onSave && hasText && !recording && !generating && (
        <button
          type="button"
          onClick={save}
          disabled={busy || saving}
          title={t.saveHint}
          className="inline-flex min-h-10 items-center gap-2 self-center rounded-pill px-4 text-sm font-semibold text-primary-strong hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50"
        >
          <Save aria-hidden="true" className="size-4" />
          {t.save}
        </button>
      )}

      <DrawerFooter>
        <Button
          type="button"
          size="lg"
          onClick={finish}
          disabled={generating || phase === "transcribing" || (!hasText && !recording)}
        >
          {generating ? t.generating : t.generate}
        </Button>
      </DrawerFooter>
    </div>
  );
}

/** Le micro reçoit le clavier à l'ouverture : Espace lance la dictée. */
function focusFirst(node: HTMLButtonElement | null) {
  node?.setAttribute("autofocus", "");
}

/** Attente racontée pendant que les lignes se préparent (ADR 0194), comme dans l'application. */
function Progress() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step >= t.steps.length - 1) return;
    const timer = window.setTimeout(() => setStep(step + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [step]);
  return (
    <div role="status" className="flex items-start gap-3 rounded-card bg-primary-softer p-4">
      <span className="animate-menao-pulse inline-flex shrink-0">
        <LogoMark className="size-6" />
      </span>
      <ul className="flex flex-col gap-1.5 text-sm">
        {t.steps.slice(0, step + 1).map((text, i) => (
          <li
            key={text}
            className={`animate-menao-fade-up flex items-center gap-1.5 ${i < step ? "text-muted-foreground" : "font-medium text-primary-strong"}`}
          >
            {i < step && <Check aria-hidden="true" className="size-3.5 shrink-0 text-success" />}
            {text}
          </li>
        ))}
      </ul>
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
  from = null,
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
  /** Ouvrage de la bibliothèque MENAO dont vient le prix. */
  from?: string | null;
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
                {price}
              </span>
            )}
          </span>
          {from && <span className="text-xs text-muted-foreground">{from}</span>}
        </span>
        {amount && <span className="text-sm font-semibold whitespace-nowrap">{amount}</span>}
      </label>
    </li>
  );
}
