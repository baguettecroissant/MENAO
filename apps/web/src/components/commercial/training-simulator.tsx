"use client";

import {
  TRAINING_CRITERIA,
  TRAINING_CRITERION_MAX,
  TRAINING_MAX_TURNS,
  TRAINING_MESSAGE_MAX_LENGTH,
  TRAINING_MIN_TURNS_FOR_REVIEW,
  TRAINING_PERSONAS,
  trainingTurnCount,
  type TrainingMessage,
  type TrainingOutcome,
  type TrainingPersona,
  type TrainingReview,
} from "@menao/core";
import { ArrowLeft, ChevronDown, ClipboardCheck, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bubble, Composer, Typing } from "@/components/assistant/assistant-ui";
import { Alert, Button, Card, focusRing } from "@/components/ui";
import { COMMERCIAL_OBJECTIONS } from "@/content/commercial/objections";
import { PencilMarks } from "@/components/objects/objects";
import { DictationButton } from "@/components/project/dictation-button";
import { TradeTools } from "@/components/objects/trade-tools";
import { fr } from "@/i18n/fr";
import { invokeFunction } from "@/lib/project/client";
import { frenchSpacing } from "@/lib/site/typography";
import { createClient } from "@/lib/supabase/client";

const t = fr.commercialTraining;

type TrainResult =
  | { status: "ok"; reply: string; ended: boolean; outcome: TrainingOutcome }
  | { status: "ok"; review: TrainingReview }
  | { status: string };

export async function invokeTraining(body: Record<string, unknown>) {
  const result = await invokeFunction<TrainResult & { status: string }>(
    createClient(),
    "commercial-copilot",
    body,
  );
  return {
    result,
    error:
      result.status === "ok"
        ? null
        : (t.errors[result.status as keyof typeof t.errors] ?? t.errors.unavailable),
  };
}

/** Meilleure note et nombre de séances du commercial, par artisan joué. */
export type TrainingBest = Partial<Record<string, { score: number; count: number }>>;

/**
 * Simulateur d'entraînement (F-74, ADR 0224 ; refait par F-464, ADR 0627) : le commercial choisit
 * un artisan fictif, lui parle par écrit (12 messages au plus) avec son fil et les objections
 * probables sous les yeux, puis le coach note l'échange sur 20 avec 3 conseils. L'échange reste
 * dans la page ; seule la note est gardée.
 */
export function TrainingSimulator({
  aside = null,
  candidateId,
  best,
}: {
  /** Sous le choix des artisans : les dernières séances. */
  aside?: ReactNode;
  /** Test de vente en entretien (ADR 0380) : la note va sur la fiche du candidat, sans aide. */
  candidateId?: string;
  best?: TrainingBest;
}) {
  const [persona, setPersona] = useState<TrainingPersona | null>(null);
  const [session, setSession] = useState(0);

  if (persona) {
    return (
      <div
        className={
          candidateId
            ? ""
            : "grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem] 3xl:grid-cols-[minmax(0,1fr)_32rem] 3xl:gap-8"
        }
      >
        <Session
          key={`${persona}-${session}`}
          persona={persona}
          candidateId={candidateId}
          onRestart={() => setSession((n) => n + 1)}
          onChange={() => setPersona(null)}
        />
        {!candidateId && <Help persona={persona} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="training-choose" className="flex flex-col gap-3 lg:gap-4">
        <h2
          id="training-choose"
          className="font-display text-[1.25rem] font-bold tracking-[-0.02em]"
        >
          {t.choose}
        </h2>
        <ul
          className={`grid grid-cols-1 gap-3 lg:gap-4 ${
            candidateId ? "sm:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-5"
          }`}
        >
          {TRAINING_PERSONAS.map((p) => {
            const mine = best?.[p];
            return (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => setPersona(p)}
                  className={`flex h-full w-full items-stretch overflow-hidden rounded-card bg-surface text-left shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] 3xl:flex-col ${focusRing}`}
                >
                  <TradeTools
                    trade={PERSONA_TRADES[p]}
                    seed={p}
                    className="w-24 sm:w-32 3xl:h-44 3xl:w-full"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1 p-4 sm:p-5">
                    <span className="font-display text-[1.125rem] leading-tight font-bold tracking-tight sm:text-[1.25rem]">
                      {t.personas[p]?.label ?? p}
                    </span>
                    <span className="text-sm leading-snug text-label">
                      {t.personas[p]?.description}
                    </span>
                    <span className="pt-1 text-sm font-semibold text-primary-strong">
                      {t.focus[p]}
                    </span>
                    {best && (
                      <span className="mt-auto pt-1 text-[0.8125rem] text-muted-foreground">
                        {mine ? t.best(mine.score, mine.count) : t.never}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {aside}
    </div>
  );
}

/** Objections que chaque artisan joué a le plus de chances de sortir. */
const PERSONA_OBJECTIONS: Record<TrainingPersona, readonly string[]> = {
  mefiant: ["arnaques", "rien", "engagement"],
  presse: ["temps", "travail", "reflechir"],
  autre_plateforme: ["arnaques", "cher", "clients"],
  debutant: ["cher", "engagement", "rien"],
  patron: ["travail", "logiciel", "temps"],
};

/** Le fil de l'échange et les réponses à portée de main, comme pendant une vraie visite. */
function Help({ persona }: { persona: TrainingPersona }) {
  const objections = PERSONA_OBJECTIONS[persona]
    .map((key) => COMMERCIAL_OBJECTIONS.find((o) => o.key === key))
    .filter((o) => o !== undefined);
  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
      <section className="rounded-card bg-surface p-5 shadow-card">
        <h2 className="pb-3 text-[1.0625rem] font-bold tracking-tight">{t.help.title}</h2>
        <ol className="flex flex-col gap-3">
          {t.help.steps.map(([title, text], i) => (
            <li key={title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[0.8125rem] font-bold text-primary-strong"
              >
                {i + 1}
              </span>
              <span className="flex flex-col text-sm leading-snug">
                <b className="text-[0.9375rem]">{title}</b>
                <span className="text-label">{frenchSpacing(text)}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="overflow-hidden rounded-card bg-surface shadow-card">
        <h2 className="px-5 pt-5 pb-2 text-[1.0625rem] font-bold tracking-tight">
          {t.help.objections}
        </h2>
        {objections.map((o) => (
          <details key={o.key} className="group border-t border-border first-of-type:border-t-0">
            <summary
              className={`flex min-h-12 cursor-pointer list-none items-center gap-3 px-5 py-2.5 text-[0.9375rem] font-semibold [&::-webkit-details-marker]:hidden ${focusRing}`}
            >
              <span className="flex-1">« {frenchSpacing(o.said)} »</span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="flex flex-col gap-2 px-5 pb-4 text-sm leading-relaxed">
              <p>{frenchSpacing(o.say)}</p>
              <p className="font-semibold text-primary-strong">{frenchSpacing(o.ask)}</p>
            </div>
          </details>
        ))}
      </section>
    </aside>
  );
}

/** Outils du métier de chaque artisan joué (voir leurs présentations dans `fr.ts`). */
const PERSONA_TRADES: Record<TrainingPersona, string> = {
  mefiant: "plombier",
  presse: "electricien",
  autre_plateforme: "peintre",
  debutant: "menuisier",
  patron: "macon",
};

function Session({
  persona,
  candidateId,
  onRestart,
  onChange,
}: {
  persona: TrainingPersona;
  candidateId?: string;
  onRestart: () => void;
  onChange: () => void;
}) {
  const router = useRouter();
  const opener = t.personas[persona]?.opener ?? "";
  const [messages, setMessages] = useState<TrainingMessage[]>([{ role: "artisan", text: opener }]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<TrainingOutcome | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<TrainingReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  const turns = trainingTurnCount(messages);
  const atLimit = turns >= TRAINING_MAX_TURNS;
  const canSend = !outcome && !atLimit && !review && !reviewing;
  const canReview = turns >= TRAINING_MIN_TURNS_FOR_REVIEW && !review && !reviewing && !pending;

  async function send(said = input) {
    const text = said.trim().slice(0, TRAINING_MESSAGE_MAX_LENGTH);
    if (!text) return;
    if (pending || !canSend) return setInput(text);
    const history = messages;
    setMessages([...history, { role: "commercial", text }]);
    setInput("");
    setPending(true);
    setError(null);
    const { result, error: failure } = await invokeTraining({
      action: "train",
      persona,
      history,
      message: text,
      ...(candidateId ? { candidateId } : {}),
    });
    setPending(false);
    if (failure || !("reply" in result)) {
      // Message non parti : il revient dans le champ pour être renvoyé.
      setMessages(history);
      setInput(text);
      return setError(failure ?? t.errors.unavailable);
    }
    setMessages((current) => [...current, { role: "artisan", text: result.reply }]);
    if (result.ended) setOutcome(result.outcome);
  }

  async function finish() {
    setReviewing(true);
    setError(null);
    const { result, error: failure } = await invokeTraining({
      action: "coach",
      persona,
      history: messages,
      ...(candidateId ? { candidateId } : {}),
    });
    setReviewing(false);
    if (failure || !("review" in result)) return setError(failure ?? t.errors.unavailable);
    setReview(result.review);
    router.refresh();
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-3 overflow-hidden rounded-card bg-surface shadow-card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <TradeTools
              trade={PERSONA_TRADES[persona]}
              seed={persona}
              className="size-12 rounded-xl"
            />
            <div className="flex min-w-0 flex-col">
              <span className="font-bold">{t.personas[persona]?.label}</span>
              <span className="text-[0.8125rem] leading-snug text-muted-foreground">
                {t.turns(turns, TRAINING_MAX_TURNS)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onChange}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm text-sm text-muted-foreground hover:text-foreground ${focusRing}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.change}
          </button>
        </div>
        <div
          ref={listRef}
          aria-live="polite"
          className="flex max-h-[55vh] min-h-48 flex-col lg:min-h-[22rem] gap-3 overflow-y-auto overscroll-contain px-4 pb-1"
        >
          {messages.map((m, i) => (
            <div key={i} className="animate-menao-fade-up flex flex-col">
              <Bubble
                role={m.role === "commercial" ? "user" : "assistant"}
                speaker={m.role === "commercial" ? t.you : t.artisan}
              >
                {m.text}
              </Bubble>
            </div>
          ))}
          {pending && <Typing label={t.thinking} />}
        </div>
        <div className="flex flex-col gap-3 border-t border-border px-4 pt-3 pb-4">
          {outcome && <p className="text-sm font-medium text-primary-strong">{t.ended[outcome]}</p>}
          {atLimit && !outcome && <p className="text-sm text-muted-foreground">{t.limit}</p>}
          {canSend && (
            <Composer
              id="training-message"
              value={input}
              onChange={setInput}
              onSubmit={() => void send()}
              pending={pending}
              maxLength={TRAINING_MESSAGE_MAX_LENGTH}
              placeholder={t.placeholder}
              label={t.inputLabel}
              sendLabel={t.send}
              mic={
                // À l'oral, la réponse part dès qu'elle est dite, comme devant l'artisan.
                <DictationButton
                  look="search"
                  labels={fr.commercialDictation}
                  onText={(heard) => void send(`${input.trim()} ${heard}`)}
                  onError={setError}
                />
              }
            />
          )}
          {!review && (
            <div className="flex flex-col gap-1">
              <Button
                type="button"
                variant={outcome || atLimit ? "primary" : "secondary"}
                onClick={finish}
                disabled={!canReview}
                className="sm:w-auto sm:self-start sm:px-6"
              >
                <ClipboardCheck aria-hidden="true" className="size-4" />
                {t.finish}
              </Button>
              {turns < TRAINING_MIN_TURNS_FOR_REVIEW && (
                <p className="text-xs text-muted-foreground">
                  {t.finishHint(TRAINING_MIN_TURNS_FOR_REVIEW)}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {reviewing && <Typing label={t.coachPending} />}
      {review && <ReviewCard review={review} onRestart={onRestart} onChange={onChange} />}
    </div>
  );
}

export function ReviewCard({
  review,
  onRestart,
  onChange,
}: {
  review: TrainingReview;
  onRestart: () => void;
  onChange: () => void;
}) {
  return (
    <Card className="animate-menao-fade-up flex flex-col gap-5">
      <div className="flex items-baseline gap-3">
        <span className="text-sm text-muted-foreground">{t.scoreLabel}</span>
        <span className="text-4xl font-medium tracking-tight tabular-nums">
          {t.score(review.total)}
        </span>
      </div>
      <dl className="flex flex-col gap-2.5">
        {TRAINING_CRITERIA.map((c) => (
          <div key={c} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 text-sm">
            <dt>{t.criteria[c]}</dt>
            <dd aria-hidden="true">
              <PencilMarks score={review.scores[c]} max={TRAINING_CRITERION_MAX} />
            </dd>
            <dd className="text-xs text-muted-foreground tabular-nums">
              {t.criterionScore(review.scores[c])}
            </dd>
          </div>
        ))}
      </dl>
      {review.breaches.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-danger">{t.breaches}</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {review.breaches.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
      )}
      {review.strengths.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">{t.strengths}</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {review.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t.tips}</h3>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed">
          {review.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ol>
      </section>
      <div className="flex flex-wrap gap-2">
        <Button type="button" block={false} onClick={onRestart}>
          <RotateCcw aria-hidden="true" className="size-4" />
          {t.again}
        </Button>
        <Button type="button" variant="secondary" block={false} onClick={onChange}>
          {t.change}
        </Button>
      </div>
    </Card>
  );
}
