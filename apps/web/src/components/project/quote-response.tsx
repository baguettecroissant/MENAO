"use client";

import { QUOTE_REFUSAL_REASONS } from "@menao/core";
import { useActionState, useCallback, useId, useState } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, FieldError, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { refuseQuote, requestQuoteRevision } from "@/lib/project/quote-actions";
import { refuseQuoteByLink, requestRevisionByLink } from "@/lib/project/quote-link-actions";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.clientQuote;

/** Devis de l'espace MENAO (identifiant) ou reçu par lien sans compte (jeton, ADR 0480). */
type Target = { quoteId: string } | { token: string };

/**
 * Réponse du client au devis (F-21) : demander une modification ou refuser, dans un tiroir. Devis
 * expiré (F-491) : demander une nouvelle version devient l'action principale.
 */
export function QuoteResponse({ expired = false, ...target }: Target & { expired?: boolean }) {
  return (
    // Toujours l'un sous l'autre : le panneau du devis est étroit (check-up particulier, ADR 0454).
    <div className="flex flex-col gap-2">
      <RevisionButton target={target} expired={expired} />
      <RefusalButton target={target} />
    </div>
  );
}

export function RevisionButton({
  target,
  expired = false,
}: {
  target: Target;
  /** Devis expiré : message déjà prêt, à compléter si besoin. */
  expired?: boolean;
}) {
  const fieldId = useId();
  const title = expired ? t.expired.request : t.revision.title;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, formAction, pending] = useActionState(
    reachAction(
      "token" in target
        ? requestRevisionByLink.bind(null, target.token)
        : requestQuoteRevision.bind(null, target.quoteId),
    ),
    initialFormState,
  );
  useActionSuccess(state, close);
  const error = state.fieldErrors?.message?.[0];
  return (
    <>
      <Button
        type="button"
        variant={expired ? "primary" : "outline"}
        size="lg"
        onClick={() => setOpen(true)}
      >
        {expired ? t.expired.request : t.requestChange}
      </Button>
      <Drawer open={open} onClose={close} title={title} backLabel={t.backToQuote}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="text-sm text-muted-foreground">
            {expired ? t.expired.intro : t.revision.intro}
          </p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fieldId} className="text-sm font-medium">
              {expired ? t.expired.label : t.revision.label}
            </label>
            <textarea
              id={fieldId}
              name="message"
              rows={5}
              maxLength={1000}
              defaultValue={state.values?.message ?? (expired ? t.expired.message : undefined)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              className={`${inputClasses} min-h-32 py-3`}
            />
            {error && <FieldError id={`${fieldId}-error`}>{error}</FieldError>}
          </div>
          <Button type="submit" size="lg" disabled={pending}>
            {t.revision.submit}
          </Button>
        </form>
      </Drawer>
    </>
  );
}

function RefusalButton({ target }: { target: Target }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, formAction, pending] = useActionState(
    reachAction(
      "token" in target
        ? refuseQuoteByLink.bind(null, target.token)
        : refuseQuote.bind(null, target.quoteId),
    ),
    initialFormState,
  );
  useActionSuccess(state, close);
  const reasonError = state.fieldErrors?.reason?.[0];
  return (
    <>
      <Button type="button" variant="danger-text" size="md" onClick={() => setOpen(true)}>
        {t.refuse}
      </Button>
      <Drawer open={open} onClose={close} title={t.refusal.title} backLabel={t.backToQuote}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="text-sm text-muted-foreground">{t.refusal.intro}</p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <fieldset
            className="flex flex-col gap-2"
            aria-describedby={reasonError ? "refusal-reason-error" : undefined}
          >
            <legend className="mb-1 text-sm font-medium">{t.refusal.reason}</legend>
            {QUOTE_REFUSAL_REASONS.map((reason) => (
              <label
                key={reason}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-input border border-border bg-surface px-4 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-softer"
              >
                <input
                  type="radio"
                  name="reason"
                  value={reason}
                  defaultChecked={state.values?.reason === reason}
                  className="size-4 accent-primary"
                />
                {t.refusal.reasons[reason]}
              </label>
            ))}
            {reasonError && <FieldError id="refusal-reason-error">{reasonError}</FieldError>}
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="refusal-comment" className="text-sm font-medium">
              {t.refusal.comment}{" "}
              <span className="font-normal text-muted-foreground">{t.refusal.optional}</span>
            </label>
            <textarea
              id="refusal-comment"
              name="comment"
              rows={3}
              maxLength={500}
              defaultValue={state.values?.comment}
              className={`${inputClasses} min-h-24 py-3`}
            />
          </div>
          <Button type="submit" variant="danger" size="lg" disabled={pending}>
            {t.refusal.submit}
          </Button>
        </form>
      </Drawer>
    </>
  );
}
