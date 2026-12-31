"use client";

import type { RetentionView } from "@menao/core";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { formatDay } from "@/lib/format";

const t = fr.linkPayment;

/**
 * « Une réserve n'est pas levée ? » (lot 114, F-299, maquette P114Alerte) : tant que la retenue de
 * garantie n'est pas payée, le client peut signaler une réserve, depuis son lien ou son espace ;
 * elle reste bloquée et l'artisan est prévenu. Une réserve en cours s'affiche à la place.
 */
export function RetentionReserve({
  report,
  retention,
  company,
  onReported,
}: {
  /** Action serveur liée au lien (jeton) ou au chantier (espace du particulier). */
  report: (prev: FormState, formData: FormData) => Promise<FormState>;
  retention: RetentionView;
  company: string;
  /** Après l'envoi (écran affiché par le navigateur : relire ses données). */
  onReported?: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [state, action, sending] = useActionState(reachAction(report), initialFormState);
  const handled = useRef(state);
  useEffect(() => {
    if (state === handled.current) return;
    handled.current = state;
    if (!state.error) onReported?.();
  }, [state, onReported]);
  if (retention?.mode !== "retenue" || retention.totalCents <= 0 || retention.state === "payee")
    return null;
  if (retention.state === "bloquee" && retention.reserve) {
    return (
      <p className="rounded-card border border-dashed border-border px-3.5 py-3 text-[0.8125rem] text-label">
        {t.reserveSent(formatDay(retention.reserve.at))}
      </p>
    );
  }
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-1 rounded-card border border-dashed border-border px-3.5 py-3"
    >
      <h2 id={`${id}-title`} className="font-sans text-[0.875rem] font-bold">
        {t.reserveTitle}
      </h2>
      <p className="text-[0.8125rem] text-label">{t.reserveText(company)}</p>
      {open ? (
        <form action={action} className="mt-1.5 flex flex-col gap-2">
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <label htmlFor={`${id}-text`} className="sr-only">
            {t.reserveLabel}
          </label>
          <textarea
            id={`${id}-text`}
            name="reserve"
            required
            minLength={3}
            maxLength={1000}
            rows={3}
            defaultValue={state.values?.reserve ?? ""}
            autoFocus
            className={`${inputClasses} py-3`}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" block={false} disabled={sending}>
              {sending ? t.reserveSending : t.reserveSend}
            </Button>
            <Button
              type="button"
              size="sm"
              block={false}
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              {t.reserveCancel}
            </Button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="self-start text-[0.8125rem] font-semibold text-primary-strong underline-offset-2 hover:underline"
        >
          {t.reserveOpen}
        </button>
      )}
    </section>
  );
}
