"use client";

import { REVIEW_REPLY_MAX_LENGTH } from "@menao/core";
import { useActionState, useId } from "react";
import { Alert, Button, FieldError } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { replyToReview } from "@/lib/reviews/actions";

const t = fr.pro.followUp;

/** F-28 : réponse publique de l'artisan à l'avis de son client, une seule fois. */
export function ReviewReplyForm({
  reviewId,
  chantierId,
  firstName,
}: {
  reviewId: string;
  chantierId: string;
  /** Prénom du client, pour l'invite du champ (lot 103). */
  firstName?: string;
}) {
  const [state, formAction, pending] = useActionState(
    reachAction(replyToReview.bind(null, reviewId, chantierId)),
    initialFormState,
  );
  const error = state.fieldErrors?.reply?.[0];
  // Plusieurs formulaires sur la page « Mes avis » : identifiants propres à chacun.
  const id = useId();
  if (state.success) return <Alert tone="success">{state.success}</Alert>;
  // Lot 103 (ADR 0445) : champ déjà ouvert, encadré, avec « Publier » à côté.
  return (
    <form action={formAction} noValidate className="flex flex-col gap-2">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <label htmlFor={`${id}-reply`} className="sr-only">
        {t.replyLabel}
      </label>
      <div className="flex flex-col gap-2 rounded-2xl border-[1.5px] border-primary bg-surface p-2 pl-3.5 shadow-[0_0_0_4px_var(--color-primary-soft)] sm:flex-row sm:items-end">
        <textarea
          id={`${id}-reply`}
          name="reply"
          rows={2}
          maxLength={REVIEW_REPLY_MAX_LENGTH}
          defaultValue={state.values?.reply}
          placeholder={firstName ? t.replyPlaceholder(firstName) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
          className="min-h-12 flex-1 resize-y bg-transparent py-1.5 text-sm outline-none placeholder:text-muted-foreground"
        />
        <Button type="submit" block={false} size="sm" disabled={pending} className="self-end">
          {t.replySubmit}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t.replyHint}
      </p>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </form>
  );
}
