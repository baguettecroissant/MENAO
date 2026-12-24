"use client";

import { OBJECTION_MAX_LENGTH, OBJECTION_PRESETS, type ObjectionAnswer } from "@menao/core";
import { LoaderCircle, Mic, RefreshCw } from "lucide-react";
import { useState } from "react";
import { RealObject } from "@/components/objects/objects";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { DictationButton } from "@/components/project/dictation-button";
import { Alert, Button, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { invokeFunction } from "@/lib/project/client";
import { createClient } from "@/lib/supabase/client";

const t = fr.commercialCoach.objection;
const labels = {
  ...fr.search.dictation,
  start: t.dictation.start,
  stop: t.dictation.stop,
  transcribing: t.dictation.transcribing,
};

/**
 * Réponse express à une objection (F-198, ADR 0398) : dite au micro, choisie ou écrite ; deux
 * lignes à dire et une question à poser, d'après le guide terrain. Rien n'est gardé.
 */
export function ObjectionCoach() {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [answer, setAnswer] = useState<ObjectionAnswer | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(objection: string) {
    const said = objection.trim();
    if (said.length < 3) return setError(t.errors.invalid ?? null);
    setPending(true);
    setError(null);
    setAsked(said);
    const result = await invokeFunction<{ status: string } & Partial<ObjectionAnswer>>(
      createClient(),
      "commercial-copilot",
      { action: "objection", text: said.slice(0, OBJECTION_MAX_LENGTH) },
    );
    setPending(false);
    if (result.status === "ok" && "say" in result && result.say && result.ask) {
      setAnswer({ say: result.say, ask: result.ask });
    } else {
      setAnswer(null);
      setError(t.errors[result.status] ?? t.errors.unavailable ?? null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* En démo (ADR 0344), la dictée, les objections proposées et l'envoi s'arrêtent avant le
          coach, avec un message : la démo n'a pas de compte. Sans démo, ces attributs ne font rien. */}
      <div className="flex flex-col items-center gap-3.5 py-2" data-demo-block="coach">
        <DictationButton
          look="object"
          object={<RealObject name="micro" className="size-24" />}
          labels={labels}
          onText={(heard) => {
            setText(heard);
            void ask(heard);
          }}
          onError={setError}
        />
        <p className="text-[0.8125rem] text-muted-foreground">{t.or}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {OBJECTION_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={pending}
              onClick={() => {
                setText(preset);
                void ask(preset);
              }}
              className="min-h-10 rounded-full border border-border-strong bg-surface px-4 text-sm font-semibold hover:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>
      <form
        className="flex flex-col gap-3"
        data-demo-submit="coach"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <Field
          label={t.typeLabel}
          name="objection"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={OBJECTION_MAX_LENGTH}
          autoComplete="off"
        />
        <Button type="submit" variant="secondary" disabled={pending || !text.trim()}>
          {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          {pending ? t.thinking : t.submit}
        </Button>
      </form>
      {error && <Alert tone="error">{error}</Alert>}
      {answer && asked && (
        <section
          aria-live="polite"
          className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-4 shadow-card"
        >
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold tracking-[0.05em] text-muted-foreground uppercase">
              {t.heSays}
            </span>
            <b className="text-lg leading-snug">« {asked} »</b>
          </div>
          <PaperSheet className="flex flex-col gap-1.5 py-4 pr-4 pl-9">
            <span className="text-xs font-bold tracking-[0.05em] text-muted-foreground uppercase">
              {t.say}
            </span>
            <p className="text-lg leading-relaxed font-semibold">« {answer.say} »</p>
          </PaperSheet>
          <div className="flex flex-col gap-1.5 rounded-card bg-background px-3.5 py-3">
            <span className="text-xs font-bold tracking-[0.05em] text-muted-foreground uppercase">
              {t.ask}
            </span>
            <p className="text-[0.90625rem]">« {answer.ask} »</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => void ask(asked)}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              {t.another}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setAnswer(null);
                setAsked(null);
                setText("");
              }}
            >
              <Mic aria-hidden="true" className="size-4" />
              {t.fresh}
            </Button>
          </div>
        </section>
      )}
      <p className="text-[0.8125rem] text-muted-foreground">{t.privacy}</p>
    </div>
  );
}
