"use client";

import { OBJECTION_MAX_LENGTH, type ObjectionAnswer } from "@menao/core";
import { ArrowLeft, ChevronRight, LoaderCircle, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { RealObject } from "@/components/objects/objects";
import { SoftwareDoor } from "@/components/commercial/software-door";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { DictationButton } from "@/components/project/dictation-button";
import { RichText } from "@/components/site/rich-text";
import { Alert, Button, ButtonLink, Field } from "@/components/ui";
import { COMMERCIAL_OBJECTIONS } from "@/content/commercial/objections";
import { fr } from "@/i18n/fr";
import { invokeFunction } from "@/lib/project/client";
import { frenchSpacing } from "@/lib/site/typography";
import { createClient } from "@/lib/supabase/client";

const t = fr.commercialCoach.objection;
const labels = {
  ...fr.search.dictation,
  start: t.dictation.start,
  stop: t.dictation.stop,
  transcribing: t.dictation.transcribing,
};

type Shown = ObjectionAnswer & {
  /** Clé de l'objection du guide ; null pour une objection dite ou écrite. */
  key: string | null;
  said: string;
  proof: string | null;
};

const fromGuide = (o: (typeof COMMERCIAL_OBJECTIONS)[number]): Shown => o;
const FIRST = COMMERCIAL_OBJECTIONS[0] ? fromGuide(COMMERCIAL_OBJECTIONS[0]) : null;

/**
 * Réponse à une objection (F-198, ADR 0398 ; refaite par F-464, ADR 0627) : les objections
 * courantes répondent sans IA ni réseau (réponse, question, preuve à ouvrir). L'IA ne sert que pour
 * une objection inédite, dite ou écrite, ou une autre formulation. Rien n'est gardé.
 */
export function ObjectionCoach({ code = null }: { code?: string | null }) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  // Au téléphone, la réponse prend la place de la liste : on remonte en haut de l'outil.
  const reveal = () =>
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "nearest" }));

  function pick(next: Shown | null) {
    setShown(next);
    setError(null);
    reveal();
  }

  async function ask(objection: string, from: Shown | null = null) {
    const said = objection.trim();
    if (said.length < 3) return setError(t.errors.invalid ?? null);
    setPending(true);
    setError(null);
    const result = await invokeFunction<{ status: string } & Partial<ObjectionAnswer>>(
      createClient(),
      "commercial-copilot",
      { action: "objection", text: said.slice(0, OBJECTION_MAX_LENGTH) },
    );
    setPending(false);
    if (result.status === "ok" && "say" in result && result.say && result.ask) {
      setShown({
        key: from?.key ?? null,
        said,
        say: result.say,
        ask: result.ask,
        proof: from?.proof ?? null,
      });
      reveal();
    } else {
      setError(t.errors[result.status] ?? t.errors.unavailable ?? null);
    }
  }

  const current = shown ?? FIRST;

  return (
    <div
      ref={top}
      className="grid scroll-mt-24 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-8 3xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]"
    >
      <div className={`flex flex-col gap-4 ${shown ? "max-lg:hidden" : ""}`}>
        <ul
          aria-label={t.listLabel}
          className="overflow-hidden rounded-card bg-surface shadow-card"
        >
          {COMMERCIAL_OBJECTIONS.map((o) => {
            const on = current?.key === o.key;
            return (
              <li key={o.key} className="border-t border-border first:border-t-0">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(fromGuide(o))}
                  className={`flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left text-[0.9375rem] font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset ${
                    on
                      ? "lg:bg-primary-softer lg:text-primary-strong max-lg:hover:bg-background"
                      : "hover:bg-background"
                  }`}
                >
                  <span className="flex-1">{frenchSpacing(o.said)}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </button>
              </li>
            );
          })}
        </ul>
        {/* En démo (ADR 0344), la dictée et l'envoi s'arrêtent avant le coach, avec un message : la
            démo n'a pas de compte. Sans démo, ces attributs ne font rien. */}
        <form
          className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card"
          data-demo-submit="coach"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(text);
          }}
        >
          <div className="flex items-center gap-3">
            <RealObject name="micro" className="size-14" />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[0.9375rem]">{t.otherTitle}</b>
              <span className="text-[0.8125rem] leading-snug text-muted-foreground">
                {t.otherHint}
              </span>
            </span>
            <span data-demo-block="coach">
              <DictationButton
                look="search"
                labels={labels}
                onText={(heard) => {
                  setText(heard);
                  void ask(heard);
                }}
                onError={setError}
              />
            </span>
          </div>
          <Field
            label={t.typeLabel}
            name="objection"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={OBJECTION_MAX_LENGTH}
            autoComplete="off"
          />
          <Button type="submit" variant="secondary" disabled={pending || !text.trim()}>
            {pending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
            {pending ? t.thinking : t.submit}
          </Button>
          <p className="text-xs text-muted-foreground">{t.privacy}</p>
        </form>
        {error && !shown && <Alert tone="error">{error}</Alert>}
      </div>

      {current && (
        <section
          aria-live="polite"
          aria-label={t.answerLabel}
          className={`flex flex-col gap-5 lg:sticky lg:top-6 ${shown ? "" : "max-lg:hidden"}`}
        >
          <button
            type="button"
            onClick={() => pick(null)}
            className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-semibold text-primary-strong lg:hidden"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.all}
          </button>
          <PaperSheet className="oc-sheet flex max-w-none! flex-col gap-5 py-6 pr-5 pl-9 sm:gap-7 sm:py-9 sm:pr-10 sm:pl-14">
            <p className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-muted-foreground">{t.heSays}</span>
              <span className="font-display text-[1.375rem] leading-tight font-bold tracking-tight sm:text-[1.75rem]">
                « {frenchSpacing(current.said)} »
              </span>
            </p>
            <p className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-primary-strong">{t.say}</span>
              <span className="max-w-3xl text-[1.1875rem] leading-relaxed font-medium text-pretty sm:text-[1.4375rem]">
                {frenchSpacing(current.say)}
              </span>
            </p>
            <p className="flex flex-col gap-1.5 border-t border-border pt-5">
              <span className="text-sm font-semibold text-primary-strong">{t.ask}</span>
              <span className="text-[1.0625rem] leading-relaxed sm:text-lg">
                {frenchSpacing(current.ask)}
              </span>
            </p>
          </PaperSheet>
          {current.proof && (
            <div className="flex items-center gap-4 rounded-card bg-surface p-4 shadow-card sm:gap-6 sm:px-6">
              <RealObject name="tablette" className="size-16 sm:size-20" />
              <p className="flex min-w-0 flex-1 flex-col gap-0.5 leading-snug">
                <span className="text-sm font-semibold text-muted-foreground">{t.proof}</span>
                <span className="text-[1rem] sm:text-[1.0625rem]">
                  <RichText text={current.proof} />
                </span>
              </p>
            </div>
          )}
          {COMMERCIAL_OBJECTIONS.find((o) => o.key === current.key)?.software && (
            <SoftwareDoor code={code}>
              {(door) => (
                <div className="flex flex-col gap-4 rounded-card bg-surface p-4 shadow-card sm:px-6 sm:py-5">
                  <p className="flex flex-col gap-1">
                    <b className="text-[1.0625rem]">{door.title}</b>
                    <span className="text-[0.9375rem] text-label sm:text-base">{door.text}</span>
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <ButtonLink href={door.href} className="max-sm:w-full">
                      {door.show}
                    </ButtonLink>
                    {door.share && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={door.share}
                        className="sm:w-auto sm:px-6"
                      >
                        {door.shareLabel}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </SoftwareDoor>
          )}
          {error && shown && <Alert tone="error">{error}</Alert>}
          <div data-demo-block="coach" className="self-start max-sm:w-full">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => void ask(current.said, current)}
              className="sm:w-auto sm:px-6"
            >
              {pending ? (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Sparkles aria-hidden="true" className="size-4" />
              )}
              {pending ? t.thinking : t.another}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
