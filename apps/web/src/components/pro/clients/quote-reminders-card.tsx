"use client";

import { useActionState } from "react";
import { Alert, Button, Card, CardTitle, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { saveQuoteReminders } from "@/lib/artisan/clients-actions";

const t = fr.pro.clients.reminders;

/** Relances des devis sans réponse (F-285, ADR 0480) : délai, avant la fin de validité, un mot. */
export function QuoteRemindersCard({
  initial,
}: {
  initial: { days: number; beforeEnd: boolean; message: string };
}) {
  const [state, action, pending] = useActionState(
    reachAction(saveQuoteReminders),
    initialFormState,
  );
  const values = state.values;
  const daysError = state.fieldErrors?.days?.[0];
  const messageError = state.fieldErrors?.message?.[0];
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle title={t.title} description={t.intro} />
      <form action={action} noValidate className="flex flex-col gap-4">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.success && <Alert tone="success">{state.success}</Alert>}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="reminder-days" className="text-sm font-semibold">
            {t.days}
          </label>
          <div className="flex items-center gap-3">
            <input
              id="reminder-days"
              name="days"
              type="number"
              inputMode="numeric"
              min={0}
              max={30}
              defaultValue={values?.days ?? String(initial.days)}
              aria-invalid={daysError ? true : undefined}
              aria-describedby="reminder-days-hint"
              className={`${inputClasses} w-24 text-right tabular-nums`}
            />
            <span className="text-sm text-muted-foreground">{t.daysUnit}</span>
          </div>
          {daysError && <p className="text-sm text-danger">{daysError}</p>}
          <Hint id="reminder-days-hint">{t.daysHint}</Hint>
        </div>
        <label className="flex items-center gap-3 text-[0.9375rem]">
          <input
            type="checkbox"
            name="beforeEnd"
            defaultChecked={values ? values.beforeEnd === "on" : initial.beforeEnd}
            className="size-[1.125rem] shrink-0 accent-ink"
          />
          {t.beforeEnd}
        </label>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="reminder-message" className="text-sm font-semibold">
            {t.message}
          </label>
          <textarea
            id="reminder-message"
            name="message"
            rows={3}
            maxLength={500}
            defaultValue={values?.message ?? initial.message}
            aria-invalid={messageError ? true : undefined}
            aria-describedby="reminder-message-hint"
            className={`${inputClasses} min-h-20 py-3`}
          />
          {messageError && <p className="text-sm text-danger">{messageError}</p>}
          <Hint id="reminder-message-hint">{t.messageHint}</Hint>
        </div>
        <Button type="submit" block={false} disabled={pending} className="self-start">
          {t.save}
        </Button>
      </form>
    </Card>
  );
}
