"use client";

import {
  availableFromChoices,
  type AvailabilityStatus,
  type AvailableFromChoice,
} from "@menao/core";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Alert, Button, Field, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveAvailableFrom, savePause } from "@/lib/artisan/agenda-actions";
import { initialFormState } from "@/lib/auth/form";
import { formatDayMonth, formatDayMonthShort } from "@/lib/format";
import { reachAction } from "@/lib/reach-server";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.pro.agenda.availability;

const CHOICE =
  "inline-flex min-h-10 items-center rounded-pill border bg-surface px-4 text-sm font-medium transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-70";

/**
 * Recevoir ou non de nouvelles demandes (F-44 ; F-454) : un interrupteur, et la date des
 * prochains chantiers possibles, à changer d'un toucher.
 */
export function StatusCard({
  status,
  paused,
  availableFrom,
  today,
  visible,
}: {
  status: AvailabilityStatus;
  paused: boolean;
  availableFrom: string | null;
  today: string;
  /** Profil visible hors pause (validation, abonnement, paiements). */
  visible: boolean;
}) {
  const [pauseState, pauseAction, pausing] = useActionState(
    reachAction(savePause),
    initialFormState,
  );
  const [choosing, setChoosing] = useState(false);
  // Le geste se voit tout de suite, sans attendre la réponse.
  const on = pausing ? paused : !paused;
  const withdrawn = status.kind === "pause" || status.kind === "conges";
  const saved = availableFrom && availableFrom > today ? availableFrom : null;

  return (
    <section
      aria-labelledby="statut-titre"
      className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-6"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-6">
        <form action={pauseAction} className="max-sm:order-2 max-sm:row-start-1 max-sm:col-start-2">
          <input type="hidden" name="paused" value={paused ? "non" : "oui"} />
          <button
            type="submit"
            role="switch"
            aria-checked={on}
            aria-label={t.status.toggle}
            disabled={pausing}
            className="relative block h-8 w-[3.375rem] rounded-full bg-border-strong transition-colors before:absolute before:-inset-2 after:absolute after:top-0.5 after:left-0.5 after:size-7 after:rounded-full after:bg-white after:shadow after:transition-transform focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-checked:bg-primary aria-checked:after:translate-x-[1.375rem]"
          />
        </form>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="statut-titre" className="text-[1.125rem] leading-tight sm:text-[1.375rem]">
            {status.kind === "pause" ? (
              t.status.pause.title
            ) : status.kind === "conges" ? (
              t.status.conges.title(formatDayMonth(status.until))
            ) : (
              <>
                <span className="max-sm:hidden">{t.status.title}</span>
                <span className="sm:hidden">{t.status.titleShort}</span>
              </>
            )}
          </h2>
          <p className="text-[0.9375rem] text-muted-foreground">
            {withdrawn ? (
              t.status[status.kind === "pause" ? "pause" : "conges"].text
            ) : (
              <>
                <span className="max-sm:hidden">{t.from.lead}</span>
                <span className="sm:hidden">{t.from.leadShort}</span>{" "}
                <span className="font-semibold text-foreground">
                  {saved ? t.from.since(formatDayMonth(saved)) : t.from.nowShort}
                </span>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={choosing}
          aria-controls="date-chantiers"
          onClick={() => setChoosing((v) => !v)}
          className={`${buttonClasses({ variant: "secondary", size: "sm", block: false })} max-sm:col-span-2 max-sm:row-start-2 max-sm:-my-1.5 max-sm:justify-self-start max-sm:border-0 max-sm:px-0 max-sm:text-ink`}
        >
          {t.from.change}
        </button>
      </div>
      {(pauseState.error || !visible) && (
        <div className="mt-4 flex flex-col gap-2">
          {pauseState.error && <Alert tone="error">{pauseState.error}</Alert>}
          {!visible && (
            <Alert tone="info">
              {t.status.visibilityHidden}{" "}
              <Link href="/pro/entreprise" className="font-medium underline underline-offset-2">
                {fr.pro.space.myCompany}
              </Link>
            </Alert>
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {pauseState.success}
      </p>
      {choosing && <AvailableFrom saved={saved} today={today} onSaved={() => setChoosing(false)} />}
    </section>
  );
}

/** Date des prochains chantiers possibles : quatre choix, ou une autre date. */
function AvailableFrom({
  saved,
  today,
  onSaved,
}: {
  saved: string | null;
  today: string;
  onSaved: () => void;
}) {
  const [state, action, pending] = useActionState(reachAction(saveAvailableFrom), initialFormState);
  useActionSuccess(state, onSaved);
  const choices = availableFromChoices(today);
  const matching = choices.find((c) => c.date === saved)?.key ?? null;
  const [other, setOther] = useState(saved !== null && matching === null);
  const label = (key: AvailableFromChoice, date: string | null) =>
    date ? t.from.choiceLabel(t.from.choices[key], formatDayMonthShort(date)) : t.from.choices[key];

  return (
    <div
      id="date-chantiers"
      className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:mt-6 sm:pt-5"
    >
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">{t.from.title}</h3>
        <p className="text-sm text-muted-foreground">{t.from.text}</p>
      </div>
      <form action={action} className="flex flex-wrap gap-2">
        {choices.map(({ key, date }) => (
          <button
            key={key}
            type="submit"
            name="availableFrom"
            value={date ?? ""}
            aria-pressed={!other && matching === key}
            disabled={pending}
            onClick={() => setOther(false)}
            className={`${CHOICE} border-border hover:border-primary/50 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white`}
          >
            {label(key, date)}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={other}
          aria-expanded={other}
          aria-controls="autre-date"
          onClick={() => setOther((v) => !v)}
          className={`${CHOICE} border-dashed border-border-strong hover:border-primary/50 aria-pressed:border-ink aria-pressed:text-ink`}
        >
          {t.from.other}
        </button>
      </form>
      {other && (
        <form
          id="autre-date"
          action={action}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="sm:w-60">
            <Field
              name="availableFrom"
              type="date"
              min={today}
              label={t.from.otherLabel}
              defaultValue={state.values?.availableFrom ?? saved ?? ""}
              errors={state.fieldErrors?.availableFrom}
              className="bg-surface"
            />
          </div>
          <Button type="submit" block={false} disabled={pending}>
            {t.from.save}
          </Button>
        </form>
      )}
      {state.error && <Alert tone="error">{state.error}</Alert>}
    </div>
  );
}
