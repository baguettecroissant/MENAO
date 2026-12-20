"use client";

import type { VisitAnswer } from "@menao/core";
import { CalendarClock, Check } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { answerVisitConfirmation } from "@/lib/project/visit-confirmation";

const t = fr.visitConfirmation;

/**
 * « Je confirme » ou « Je dois décaler » (F-333) : un toucher, la réponse reste modifiable tant
 * que la visite n'a pas commencé. Aucune réponse n'est envoyée à l'ouverture de la page (les
 * aperçus de lien des messageries ne répondent jamais à la place du client).
 */
export function VisitConfirmationAnswer({
  code,
  artisan,
  initial,
}: {
  code: string;
  artisan: string;
  initial: VisitAnswer | null;
}) {
  const [answer, setAnswer] = useState<VisitAnswer | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function send(value: VisitAnswer) {
    setError(null);
    startTransition(async () => {
      const result = await answerVisitConfirmation(code, value);
      if ("error" in result) setError(result.error);
      else setAnswer(result.answer);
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
