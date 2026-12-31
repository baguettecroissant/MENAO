"use client";

import type { VisitAnswer } from "@menao/core";
import { CalendarClock, Check } from "lucide-react";
import { useState, useTransition } from "react";
import { WallCalendar, type CalendarMark } from "@/components/objects/wall-calendar";
import { Alert, Button, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { answerVisitConfirmation } from "@/lib/project/visit-confirmation";
import { solidHyphens } from "@/lib/site/typography";
import { reachServer } from "@/lib/reach-server";

const t = fr.visitConfirmation;

const MARKS: Record<VisitAnswer, CalendarMark> = { confirme: "ring", a_decaler: "later" };

/**
 * Le rendez-vous de demain (F-333, F-358) : sa date sur l'éphéméride du mur, et la question à côté.
 * La réponse s'y note au crayon : le jour entouré, ou reporté. `state` : « annule » et « ferme »
 * n'attendent plus de réponse.
 */
export function VisitBoard({
  code,
  artisan,
  iso,
  title,
  when,
  state,
  initial,
}: {
  code: string;
  artisan: string;
  iso: string;
  title: string;
  /** « Vendredi 26 déc. à 9h00 à Nice ». */
  when: string;
  state: "ouvert" | "annule" | "ferme";
  initial: VisitAnswer | null;
}) {
  const [answer, setAnswer] = useState<VisitAnswer | null>(initial);
  const closed =
    state === "annule"
      ? { title: t.cancelledTitle, text: t.cancelledText }
      : { title: t.closedTitle, text: t.closedText };
  return (
    <div className="mx-auto grid w-full max-w-4xl items-center gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] md:gap-14 md:pt-[12vh]">
      <WallCalendar
        iso={iso}
        mark={state === "annule" ? "struck" : answer && MARKS[answer]}
        className="mx-auto w-[min(15rem,56vw)] md:w-full md:max-w-[21rem]"
      />
      <section className="flex flex-col gap-5 rounded-[1.625rem] bg-surface p-5 shadow-[0_1.75rem_3.5rem_-1.75rem_rgb(60_40_10/0.55)] sm:p-8">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-[1.75rem] leading-[1.1] font-bold tracking-[-0.03em] text-balance sm:text-[2.25rem]">
            {solidHyphens(title)}
          </h1>
          <p className="text-lg text-label first-letter:uppercase">{when}</p>
        </header>
        {state === "ouvert" ? (
          <VisitConfirmationAnswer
            code={code}
            artisan={artisan}
            answer={answer}
            onAnswer={setAnswer}
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg font-bold">{closed.title}</h2>
            <p className="text-label">{closed.text}</p>
            <TextLink href="/mon-espace">{t.space}</TextLink>
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * « Je confirme » ou « Je dois décaler » (F-333) : un toucher, la réponse reste modifiable tant
 * que la visite n'a pas commencé. Aucune réponse n'est envoyée à l'ouverture de la page (les
 * aperçus de lien des messageries ne répondent jamais à la place du client).
 */
function VisitConfirmationAnswer({
  code,
  artisan,
  answer,
  onAnswer,
}: {
  code: string;
  artisan: string;
  answer: VisitAnswer | null;
  onAnswer: (answer: VisitAnswer) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function send(value: VisitAnswer) {
    setError(null);
    startTransition(async () => {
      const result = await reachServer(answerVisitConfirmation(code, value));
      if ("error" in result) setError(result.error);
      else onAnswer(result.answer);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {answer === null ? (
        <>
          <p className="text-lg font-semibold">{t.question}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="button" onClick={() => send("confirme")} disabled={pending}>
              <Check aria-hidden="true" className="size-5" />
              {t.confirm}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => send("a_decaler")}
              disabled={pending}
            >
              <CalendarClock aria-hidden="true" className="size-5" />
              {t.postpone}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Alert tone={answer === "confirme" ? "success" : "info"}>
            <span role="status">
              {answer === "confirme" ? t.confirmed(artisan) : t.postponed(artisan)}
            </span>
          </Alert>
          <Button
            type="button"
            variant="secondary"
            block={false}
            onClick={() => send(answer === "confirme" ? "a_decaler" : "confirme")}
            disabled={pending}
            className="self-start"
          >
            {answer === "confirme" ? t.changeToPostpone : t.changeToConfirm}
          </Button>
        </>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
